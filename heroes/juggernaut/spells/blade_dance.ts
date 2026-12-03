// Blade Dance (passive): Juggernaut's blows sometimes land as critical hits.
// As in Dota it covers his attacks (also those he makes while spinning in
// Blade Fury) and every Omnislash slash: they call bladeDance() with their
// damage. Blade Fury's own ticks don't crit (Dota's can_crit is 0).
import type { Vector } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import type { Target } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { chest } from '../../common'
import type { SimpleSpell, SimpleSpellContext } from '../../simple'

const chance = 0.35
const multiplier = 2
const critFx = dotaFx('particles/units/heroes/hero_juggernaut/juggernaut_crit_tgt.vpcf', 'particles/abilities/melee/melee_impact_heavy.vpcf')

/** bladeDance rolls a crit on amount against target, with its effect and sound. */
export function bladeDance(amount: number, target: Target, ctx: SimpleSpellContext, quiet = false): number {
  if (Math.random() >= chance) return amount
  const at: Vector = chest(target)
  play(critFx, at, { seconds: 1.5 })
  sound(target.entity, dotaSound('Hero_Juggernaut.BladeDance', 'Damage.Send.Crit'))
  if (!quiet) ctx.hero.say(`Crit! ${Math.round(amount * multiplier)}`, 0.8)
  return amount * multiplier
}

export const bladeDanceSpell: SimpleSpell = {
  id: 'blade_dance',
  name: 'Blade Dance',
  short: `Passive: ${chance * 100}% of attacks and Omnislash slashes crit for x${multiplier}.`,
  cooldown: 0,
  color: '#f0c050',
  icon: dotaIcon('juggernaut_blade_dance'),
  passive: true,
  cast: () => 'Blade Dance is passive',
  modifyAttack(amount, target, ctx) {
    return bladeDance(amount, target, ctx)
  },
}
