// Chilling Touch: when it's ready, Ancient Apparition's next attack carries a
// burst of cold, +160 damage and a 1 s freeze-slow, then it cools down for
// 2.5 s. In Dota it's an autocast; the key turns the autocast on and off (on
// by default).
//
// As in Dota, the chilled attack throws its own projectile
// (ancient_apparition_chilling_touch_projectile, which bursts into its _hit
// child on landing) with the Chilling Touch cast sound. The bonus rides that
// throw (attackShot), so a plain attack landing first can't take it.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { slow } from '../../../core/status'
import { dotaIcon } from '../../../hud/icons'
import { chest } from '../../common'
import type { HeroRuntime, SimpleSpell } from '../../simple'
import { iceAmp } from './ice_vortex'

const bonus = 160
const slowSeconds = 1
const cooldown = 2.5
const A = 'particles/units/heroes/hero_ancient_apparition/'
const projectile = dotaOnly(`${A}ancient_apparition_chilling_touch_projectile.vpcf`)
/** hitFx bursts where a chilled attack lands, when the projectile above is a stand-in. */
const hitFx = dotaFx(`${A}ancient_apparition_chilling_touch_projectile_hit.vpcf`, 'particles/abilities/kelvin/ice_beam_dmg.vpcf')
const readyFx = dotaFx(`${A}ancient_apparition_chilling_touch.vpcf`, 'particles/generic/generic_slow_debuff.vpcf')
const castSound = dotaSound('Hero_Ancient_Apparition.ChillingTouch.Cast', '')
const targetSound = dotaSound('Hero_Ancient_Apparition.ChillingTouch.Target', 'Kelvin.IceGrenade.Hit')

interface Touch {
  auto: boolean
}

function touchOf(hero: HeroRuntime): Touch {
  return hero.state<Touch>('chilling_touch', () => ({ auto: true }))
}

export const chillingTouch: SimpleSpell = {
  id: 'chilling_touch',
  name: 'Chilling Touch',
  short: `When ready, your next attack deals +${bonus} and freezes the target's legs for ${slowSeconds}s. The key turns it on/off.`,
  cooldown,
  manualCooldown: true,
  color: '#bfe8ff',
  icon: dotaIcon('ancient_apparition_chilling_touch'),
  recast: () => true,
  cast(ctx) {
    const t = touchOf(ctx.hero)
    t.auto = !t.auto
    if (t.auto) play(readyFx, ctx.pawn.position, { parent: ctx.pawn.entity, points: { 1: { x: 120, y: 0, z: 0 } }, seconds: 1 })
    ctx.hero.say(`Chilling Touch ${t.auto ? 'on' : 'off'}`, 1)
    return true
  },
  frame(ctx) {
    ctx.hero.note('chilling_touch', touchOf(ctx.hero).auto ? 'auto' : 'off')
  },
  attackShot(ctx) {
    const hero = ctx.hero
    if (!touchOf(hero).auto || hero.cooldownLeft('chilling_touch') > 0) return undefined
    hero.startCooldown('chilling_touch', cooldown)
    sound(ctx.pawn.entity, castSound)
    return {
      fly: projectile,
      bonus: (amount, target, c) => amount + bonus * iceAmp(hero, target.position, c.now),
      hit: (target) => {
        slow(target.entity, slowSeconds, 0.05)
        // Dota's projectile bursts by itself (its _hit child); a stand-in needs the burst played.
        if (!projectile || !hero.attack?.projectile?.steer) play(hitFx, chest(target), { points: { 1: chest(target), 3: chest(target) }, seconds: 1.5 })
        sound(target.entity, targetSound)
      },
    }
  },
}
