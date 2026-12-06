// Searing Arrows: Clinkz's arrows burn, +65 damage each. In Dota it's an
// autocast; the key turns the autocast on and off (on by default). His
// Skeleton Archers fire Searing Arrows too, for half the bonus.
//
// Dota's top level: +65 physical damage an attack, 10 mana an arrow, no
// cooldown. No mana here, so every arrow sears while it's on. As in Dota a
// seared attack flies its own projectile (clinkz_searing_arrow, steered like
// the base attack: CP1 the target, CP4 what it chases; it bursts into its
// explosion child on landing), with Hero_Clinkz.SearingArrows as it leaves
// and SearingArrows.Impact where it lands. Every throw also ends Skeleton
// Walk (this spell answers the attack first; see skeleton_walk.ts).
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { dotaIcon } from '../../../hud/icons'
import { chest } from '../../common'
import type { SimpleSpell } from '../../simple'
import { bonesOf, searingBonus } from '../archers'
import { attackBreaksWalk } from './skeleton_walk'

const arrow = dotaOnly('particles/units/heroes/hero_clinkz/clinkz_searing_arrow.vpcf')
/** burst is played where a seared arrow lands when the arrow above is a stand-in. */
const burst = dotaFx('particles/units/heroes/hero_clinkz/clinkz_searing_arrow_launch.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const SOUND = {
  shoot: dotaSound('Hero_Clinkz.SearingArrows', ''),
  impact: dotaSound('Hero_Clinkz.SearingArrows.Impact', 'Damage.Send.Crit'),
}

export const searingArrows: SimpleSpell = {
  id: 'searing_arrows',
  name: 'Searing Arrows',
  short: `Your arrows burn for +${searingBonus} (archers' +${searingBonus / 2}). The key turns it on/off.`,
  cooldown: 0.3,
  color: '#ff5a1f',
  icon: dotaIcon('clinkz_searing_arrows'),
  recast: () => true,
  cast(ctx) {
    const b = bonesOf(ctx.hero)
    b.searing = !b.searing
    ctx.hero.say(`Searing Arrows ${b.searing ? 'on' : 'off'}`, 1)
    return true
  },
  frame(ctx) {
    ctx.hero.note('searing_arrows', bonesOf(ctx.hero).searing ? 'auto' : 'off')
  },
  attackShot(ctx) {
    const hero = ctx.hero
    attackBreaksWalk(ctx)
    if (!bonesOf(hero).searing) return undefined
    sound(ctx.pawn.entity, SOUND.shoot)
    return {
      fly: arrow,
      bonus: (amount) => amount + searingBonus,
      hit: (target) => {
        // Dota's arrow bursts by itself (its explosion child); a stand-in needs a burst played.
        if (!arrow || !hero.attack?.projectile?.steer) play(burst, chest(target), { points: { 1: chest(target), 3: chest(target) }, seconds: 1.5 })
        sound(target.entity, SOUND.impact)
      },
    }
  },
}
