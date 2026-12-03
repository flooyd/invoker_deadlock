// Brain Sap: Bane feasts on the enemy in front of him: 300 damage, and he
// heals as much.
//
// Dota's top level: 625 range, 300 damage and heal, 11 s cooldown. The look
// is Dota's bane_sap from the target to Bane (CP0 Bane, CP1 the target),
// with BrainSap and BrainSap.Target.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { dotaIcon } from '../../../hud/icons'
import { pickTarget } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'
import { baneTouched } from './nightmare'

const range = 625
const amount = 300
const sap = dotaFx('particles/units/heroes/hero_bane/bane_sap.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Bane.BrainSap', 'Abrams.Melee.Swing'),
  target: dotaSound('Hero_Bane.BrainSap.Target', 'Damage.Send.Crit'),
}

export const brainSap: SimpleSpell = {
  id: 'brain_sap',
  name: 'Brain Sap',
  short: `${amount} damage to the enemy in front, and you heal ${amount}.`,
  cooldown: 11,
  color: '#b05ad0',
  icon: dotaIcon('bane_brain_sap'),
  anim: 'brain_sap_anim',
  animSeconds: 0.4,
  cast(ctx) {
    const target = pickTarget(ctx, range, 15)
    if (!target) return 'No enemy to sap'
    play(sap, ctx.pawn.position, { parent: ctx.pawn.entity, follow: { 1: target.entity }, seconds: 1.5 })
    sound(ctx.pawn.entity, SOUND.cast)
    sound(target.entity, SOUND.target)
    baneTouched(target.entity)
    hurt(ctx.player, target.entity, amount, 'Brain Sap')
    ctx.player.heal(amount)
    return true
  },
}
