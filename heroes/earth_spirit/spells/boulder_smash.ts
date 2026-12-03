// Boulder Smash: Earth Spirit smashes the nearest Stone Remnant within 200 of
// him (or, with none, the nearest enemy), sending it along his aim. What
// travels damages every enemy it passes; a remnant also slows them and
// travels much further (2000 vs 800), as in Dota.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { addTicker, sound } from '../../../core/effects'
import { add, flat, scale } from '../../../core/math'
import { push, slow } from '../../../core/status'
import { findTarget, inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'
import { nearestRemnant, slide } from '../remnants'

const reach = 200
const damage = 320
const speed = 900
const remnantDistance = 2000
const unitDistance = 800
const hitRadius = 180
/** smashSound is the kick landing on the stone or enemy (Dota's own Cast event is silent). */
const smashSound = dotaSound('Hero_EarthSpirit.BoulderSmash.Target', 'Abrams.Melee.Swing.Charged')
const slowFactor = 0.6
const slowSeconds = 4
const casterFx = dotaFx('particles/units/heroes/hero_earth_spirit/espirit_bouldersmash_caster.vpcf', 'particles/abilities/heavy_barrage_explode.vpcf')
const trailFx = dotaFx('particles/units/heroes/hero_earth_spirit/espirit_bouldersmash_target.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf')

export const boulderSmash: SimpleSpell = {
  id: 'boulder_smash',
  name: 'Boulder Smash',
  short: `Kick the Stone Remnant (or enemy) within ${reach} along your aim: ${damage} to all it hits; a stone also slows.`,
  cooldown: 11,
  color: '#c98b4a',
  icon: dotaIcon('earth_spirit_boulder_smash'),
  anim: 'ability_01_staff_smash_anim',
  animSeconds: 0.6,
  cast(ctx) {
    const dir = flat(ctx.aim(500).dir)
    const { player, team } = ctx
    const stone = nearestRemnant(ctx.hero, ctx.pawn.position, reach)
    const enemy = stone ? undefined : inRadius(team, ctx.pawn.position, reach).sort(
      (a, b) => Math.hypot(a.position.x - ctx.pawn.position.x, a.position.y - ctx.pawn.position.y) - Math.hypot(b.position.x - ctx.pawn.position.x, b.position.y - ctx.pawn.position.y),
    )[0]
    if (!stone && !enemy) return `Nothing to smash within ${reach} (call a Stone Remnant with V)`
    play(casterFx, ctx.pawn.position, { points: { 1: ctx.pawn.position, 4: ctx.pawn.position }, seconds: 2 })
    sound(ctx.pawn.entity, dotaSound('Hero_EarthSpirit.BoulderSmash.Cast', 'Abrams.Melee.Swing.Charged'))
    const hit = new Set<number>()
    const strike = (center: import('modlock').Vector, skip?: number) => {
      for (const t of inRadius(team, center, hitRadius)) {
        if (t.entity === skip || hit.has(t.entity)) continue
        hit.add(t.entity)
        hurt(player, t.entity, damage, 'Boulder Smash')
        if (stone) slow(t.entity, slowSeconds, slowFactor)
        sound(t.entity, dotaSound('Hero_EarthSpirit.BoulderSmash.Damage', 'Abrams.Charge.HitEnemy'))
      }
    }
    sound(stone ? stone.puppet.entity : enemy!.entity, smashSound)
    if (stone) {
      stone.moving = true
      const seconds = remnantDistance / speed
      const trail = play(trailFx, stone.at, { parent: stone.puppet.entity, points: { 2: { x: seconds, y: 0, z: 0 } }, seconds: seconds + 0.5 })
      let left = remnantDistance
      addTicker((_now, dt) => {
        const step = Math.min(left, speed * dt)
        left -= step
        const moved = slide(stone, add(stone.at, scale(dir, step + 1)), step)
        strike(stone.at)
        if (left > 0 && moved) return true
        stone.moving = false
        trail.remove()
        return false
      })
    } else if (enemy) {
      // The enemy itself is the boulder: hurt it, knock it along the aim, and
      // it hits whoever it passes.
      hit.add(enemy.entity)
      hurt(player, enemy.entity, damage, 'Boulder Smash')
      sound(enemy.entity, dotaSound('Hero_EarthSpirit.BoulderSmash.Damage', 'Abrams.Charge.HitEnemy'))
      const seconds = unitDistance / speed
      if (enemy.kind === 'mob') push(enemy.entity, scale(dir, speed), seconds)
      play(trailFx, enemy.position, { parent: enemy.entity, points: { 2: { x: seconds, y: 0, z: 0 } }, seconds: seconds + 0.5 })
      let left = seconds
      addTicker((_now, dt) => {
        left -= dt
        const now = findTarget(team, enemy.entity)
        if (now) strike(now.position, enemy.entity)
        return left > 0 && now !== undefined
      })
    }
    return true
  },
}
