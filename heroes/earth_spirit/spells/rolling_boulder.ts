// Rolling Boulder: Earth Spirit curls into a boulder and, after a 0.6 s
// gather, rolls along his aim. The first enemy he hits stops him, taking
// damage and a stun. Rolling over a Stone Remnant breaks it and sends him
// faster and twice as far, with a longer stun, as in Dota. A wall stops him.
//
// A channel (another key or death breaks it) with player.move each tick:
// continuous motion that keeps the model drawn and leaves the camera alone.
import { dotaSound, loopSound } from '../../../core/dotasound'
import type { Played } from '../../../core/dotafx'
import { groundAt } from '../../../core/aim'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { add, flat, scale } from '../../../core/math'
import { stun } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'
import { blocked, breakRemnant, nearestRemnant } from '../remnants'

const gather = 0.6
const speed = 1000
const boostedSpeed = 1600
const distance = 800
const damage = 190
const stunSeconds = 0.9
const bonusStun = 0.9
const hitRadius = 160
/** Dota's sounds: the roll's loop while he rolls, a bell as he takes a stone, and the hit. */
const rollSound = dotaSound('Hero_EarthSpirit.RollingBoulder.Loop', '')
const stoneSound = dotaSound('Hero_EarthSpirit.RollingBoulder.Stone', '')
const hitSound = dotaSound('Hero_EarthSpirit.RollingBoulder.Target', 'Abrams.Charge.HitEnemy')
const formFx = dotaFx('particles/units/heroes/hero_earth_spirit/espirit_rollingboulder_form.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf')
const rollFx = dotaFx('particles/units/heroes/hero_earth_spirit/espirit_rollingboulder.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf')
const endFx = dotaFx('particles/units/heroes/hero_earth_spirit/espirit_rollingboulder_destroy.vpcf', 'particles/abilities/heavy_barrage_explode.vpcf')

export const rollingBoulder: SimpleSpell = {
  id: 'rolling_boulder',
  name: 'Rolling Boulder',
  short: `Roll along your aim (${distance}u): the first enemy hit takes ${damage} and a stun. Over a Stone Remnant: faster, further.`,
  cooldown: 4,
  color: '#a77b4f',
  icon: dotaIcon('earth_spirit_rolling_boulder'),
  cast(ctx) {
    const dir = flat(ctx.aim(500).dir)
    const { player, team } = ctx
    let pos = ctx.pawn.position
    let rolled = 0
    let limit = distance
    let pace = speed
    let boosted = false
    let last = 0
    let roll: Played | undefined
    let quiet = () => {}
    const form = play(formFx, pos, { parent: ctx.pawn.entity, seconds: gather + 0.4 })
    ctx.playAnim('ability_02_roll_start', gather)
    const finish = (at: import('modlock').Vector) => {
      quiet()
      roll?.remove()
      roll = undefined
      play(endFx, at, { points: { 3: at, 4: at }, seconds: 2 })
    }
    ctx.hero.channel({
      id: 'rolling_boulder',
      seconds: gather + (distance * 2) / boostedSpeed + 0.5,
      anim: 'ability_02_roll_loop_anim',
      still: false,
      tick(c, elapsed) {
        const dt = elapsed - last
        last = elapsed
        if (elapsed < gather) {
          player.move(pos, c.pawn.eyeAngles)
          return
        }
        if (!roll) {
          form.remove()
          roll = play(rollFx, pos, { parent: c.pawn.entity })
          sound(c.pawn.entity, dotaSound('Hero_EarthSpirit.RollingBoulder.Cast', 'Abrams.Charge.Cast'))
          quiet = loopSound(c.pawn.entity, rollSound)
        }
        // Over a remnant: break it, go faster and twice as far.
        if (!boosted) {
          const stone = nearestRemnant(c.hero, pos, 110)
          if (stone) {
            breakRemnant(c.hero, stone)
            sound(c.pawn.entity, stoneSound)
            boosted = true
            pace = boostedSpeed
            limit = rolled + (limit - rolled) * 2
          }
        }
        const step = Math.min(pace * dt, limit - rolled)
        const next = groundAt(add(pos, scale(dir, step)))
        if (blocked(pos, next)) {
          sound(c.pawn.entity, dotaSound('Hero_EarthSpirit.RollingBoulder.Destroy', 'Abrams.Charge.Wall.Impact'))
          finish(pos)
          c.hero.stopChannel(true)
          return
        }
        pos = next
        rolled += step
        player.move(pos, c.pawn.eyeAngles, scale(dir, pace))
        const victim = inRadius(team, pos, hitRadius)[0]
        if (victim) {
          hurt(player, victim.entity, damage, 'Rolling Boulder')
          stun(victim.entity, stunSeconds + (boosted ? bonusStun : 0))
          sound(victim.entity, hitSound)
          finish(pos)
          c.hero.stopChannel(true)
          return
        }
        if (rolled >= limit) {
          finish(pos)
          c.hero.stopChannel(true)
        }
      },
      end() {
        form.remove()
        quiet()
        if (roll) finish(pos)
      },
    })
    return true
  },
}
