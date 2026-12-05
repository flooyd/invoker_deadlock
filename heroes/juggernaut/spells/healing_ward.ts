// Healing Ward: Juggernaut plants his ward (Dota's model) at the crosshair,
// up to 350 away. For 25 s it heals him 5% of his max health a second while
// he's within 400, and it follows him at 325 units/s, as players walk it in
// Dota. (Dota's ward heals allies too, and dies to one hit; there are no
// allies here, and the mobs don't attack it.)
import { dotaSound, repeatSound } from '../../../core/dotasound'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { sound, soundAtPoint } from '../../../core/effects'
import { add, facingYaw, flat, scale, sub, yawOf } from '../../../core/math'
import { dotaPuppet, Puppet } from '../../../core/puppet'
import { groundAt } from '../../../core/aim'
import { dotaIcon } from '../../../hud/icons'
import { groundPoint } from '../../common'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const range = 350
const seconds = 25
const radius = 400
const healPerSecond = 0.05
const followSpeed = 325
/** keepAway is how close the ward walks up to Juggernaut. */
const keepAway = 150
const look = dotaPuppet('jugg_healing_ward')
const wardFx = dotaFx('particles/units/heroes/hero_juggernaut/juggernaut_healing_ward.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf')
const plantFx = dotaFx('particles/units/heroes/hero_juggernaut/juggernaut_healing_ward_eruption.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
/** loop hums while the ward stands (Dota's HealingWard.Loop), played again every loopSeconds. */
const loop = dotaSound('Hero_Juggernaut.HealingWard.Loop', '')
const loopSeconds = 4.15
const stopSound = dotaSound('Hero_Juggernaut.HealingWard.Stop', '')
const healFx = dotaFx('particles/units/heroes/hero_juggernaut/juggernaut_ward_heal.vpcf', 'particles/generic/generic_slow_debuff.vpcf')

interface Ward {
  puppet: Puppet | undefined
  at: import('modlock').Vector
  until: number
  fx: Played | undefined
  heal: Played | undefined
  /** last is the previous frame's time, for the step. */
  last: number
  /** quiet stops the ward's hum. */
  quiet: () => void
}

function wardOf(hero: HeroRuntime): Ward {
  return hero.state<Ward>('healing_ward', () => ({ puppet: undefined, at: { x: 0, y: 0, z: 0 }, until: 0, fx: undefined, heal: undefined, last: 0, quiet: () => {} }))
}

function clear(hero: HeroRuntime, ended = false): void {
  const w = wardOf(hero)
  w.quiet()
  w.quiet = () => {}
  // The ward's goodbye, where it stood, on a carrier of its own: one on the ward would go with it.
  if (ended && w.puppet) soundAtPoint(w.at, stopSound)
  w.fx?.remove()
  w.heal?.remove()
  w.puppet?.remove()
  w.puppet = w.fx = w.heal = undefined
  w.until = 0
  hero.note('healing_ward', undefined)
}

export const healingWard: SimpleSpell = {
  id: 'healing_ward',
  name: 'Healing Ward',
  short: `Plant a ward (${seconds}s) that follows you and heals ${healPerSecond * 100}% max health/s within ${radius}.`,
  cooldown: 60,
  color: '#7ee07e',
  icon: dotaIcon('juggernaut_healing_ward'),
  anim: 'Healing_ward_anim',
  animSeconds: 0.6,
  cast(ctx) {
    clear(ctx.hero)
    const at = groundPoint(ctx, range)
    const yaw = yawOf(flat(sub(ctx.pawn.position, at)))
    const puppet = Puppet.stand(look, at, facingYaw(yaw))
    if (!puppet) return 'The ward could not be placed here'
    const w = wardOf(ctx.hero)
    w.puppet = puppet
    w.at = at
    w.until = ctx.now + seconds
    w.last = ctx.now
    w.fx = play(wardFx, at, { parent: puppet.entity, points: { 1: { x: radius, y: 0, z: 0 }, 2: { ...at, z: at.z + 90 } } })
    play(plantFx, at, { seconds: 2 })
    sound(puppet.entity, dotaSound('Hero_Juggernaut.HealingWard.Cast', 'Mods.Armor.Healing.Rite.Cast'))
    w.quiet = repeatSound(puppet.entity, loop, loopSeconds)
    return true
  },
  frame(ctx) {
    const w = wardOf(ctx.hero)
    if (!w.puppet) return
    if (ctx.now >= w.until) return clear(ctx.hero, true)
    ctx.hero.note('healing_ward', `${(w.until - ctx.now).toFixed(0)}s`)
    const dt = Math.min(0.1, Math.max(0, ctx.now - w.last))
    w.last = ctx.now
    const me = ctx.pawn.position
    const d = Math.hypot(me.x - w.at.x, me.y - w.at.y)
    // Walk toward Juggernaut, stopping a little short of him.
    if (d > keepAway) {
      const dir = flat(sub(me, w.at))
      const step = Math.min(followSpeed * dt, d - keepAway)
      w.at = groundAt(add(w.at, scale(dir, step)))
      w.puppet.move(w.at, facingYaw(yawOf(dir)))
    }
    const inRange = ctx.pawn.health > 0 && d <= radius
    if (inRange) {
      ctx.player.heal(ctx.pawn.maxHealth * healPerSecond * dt)
      w.heal ??= play(healFx, me, { parent: ctx.pawn.entity })
    } else if (w.heal) {
      w.heal.remove()
      w.heal = undefined
    }
  },
  // frame stops while he's dead: the ward would stand frozen, humming, till he respawns.
  died(hero) {
    clear(hero, true)
  },
  dispose(hero) {
    clear(hero)
  },
}
