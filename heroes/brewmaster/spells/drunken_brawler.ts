// Drunken Brawler: Brewmaster's punches sometimes land as huge critical hits,
// and blows aimed at him sometimes miss. Activate it to go into a fiery
// drunken stance for a while: far more crits and dodges. Dota's top level:
// 20% crits for 180%, 30% dodge; Brew Up (the active) raises both by 150%
// for 5 s, on a 9 s cooldown. Crits play Brawler.Crit.
import type { Vector } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { dotaIcon } from '../../../hud/icons'
import { chest } from '../../common'
import type { SimpleSpell, SimpleSpellContext } from '../../simple'

const critChance = 0.2
const stanceCritChance = 0.5
const critMultiplier = 1.8
const dodgeChance = 0.3
const stanceDodgeChance = 0.75
const stanceSeconds = 5
const critSound = dotaSound('Hero_Brewmaster.Brawler.Crit', '')
const critFx = dotaFx('particles/units/heroes/hero_brewmaster/brewmaster_drunkenbrawler_crit.vpcf', 'particles/abilities/melee/melee_impact_heavy.vpcf')
const stanceFx = dotaFx('particles/units/heroes/hero_brewmaster/brewmaster_drunken_stance_fire.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')

function stance(ctx: SimpleSpellContext): { until: number } {
  return ctx.hero.state('stance', () => ({ until: 0 }))
}

export const drunkenBrawler: SimpleSpell = {
  id: 'drunken_brawler',
  name: 'Drunken Brawler',
  short: `${critChance * 100}% crits (x${critMultiplier}), ${dodgeChance * 100}% dodge; active: ${stanceSeconds}s stance with ${stanceCritChance * 100}% / ${stanceDodgeChance * 100}%.`,
  cooldown: 9,
  color: '#ff9a4a',
  icon: dotaIcon('brewmaster_drunken_brawler'),
  anim: 'cast_drunken_brawler_gesture',
  animSeconds: 0.6,
  cast(ctx) {
    stance(ctx).until = ctx.now + stanceSeconds
    play(stanceFx, ctx.pawn.position, { parent: ctx.pawn.entity, seconds: stanceSeconds })
    sound(ctx.pawn.entity, dotaSound('Hero_Brewmaster.Brawler.Cast', 'Inferno.FlameDash.Modifier.Start'))
    return true
  },
  frame(ctx) {
    const left = stance(ctx).until - ctx.now
    ctx.hero.note('drunken_brawler', left > 0 ? `stance ${left.toFixed(0)}s` : undefined)
  },
  modifyAttack(amount, target, ctx) {
    const chance = ctx.now < stance(ctx).until ? stanceCritChance : critChance
    if (Math.random() >= chance) return amount
    const at: Vector = chest(target)
    play(critFx, at, { points: { 2: at }, seconds: 1.5 })
    ctx.hero.say(`Crit! ${Math.round(amount * critMultiplier)}`, 0.8)
    sound(target.entity, critSound)
    return amount * critMultiplier
  },
  incoming(amount, _hit, ctx) {
    const chance = ctx.now < stance(ctx).until ? stanceDodgeChance : dodgeChance
    return Math.random() < chance ? 0 : amount
  },
}
