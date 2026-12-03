// Incapacitating Bite (passive): Broodmother's venom cripples what she bites:
// +12 damage on the bite, and for 2 s the bitten is slowed 30% and misses
// 60% of its blows on her.
//
// Dota's top level: 60% miss chance, 30% slow, 2 s, +12 attack damage. The
// game can't tell attacks from spells, so the misses are any damage the
// bitten deals her, and only on her (the mod hears damage to its own hero
// only). The look is Dota's broodmother_poison_debuff on the bitten.
import { dotaOnly, Marks } from '../../../core/dotafx'
import { slow } from '../../../core/status'
import { now } from '../../../core/clock'
import { dotaIcon } from '../../../hud/icons'
import type { SimpleSpell } from '../../simple'

const seconds = 2
const miss = 0.6
const slowFactor = 0.7
const bonus = 12
const poisoned = new Marks(dotaOnly('particles/units/heroes/hero_broodmother/broodmother_poison_debuff.vpcf'), 0)
const bitten = new Map<number, number>()

export const incapacitatingBite: SimpleSpell = {
  id: 'incapacitating_bite',
  name: 'Incapacitating Bite',
  short: `Passive: bites deal +${bonus}, slow ${Math.round((1 - slowFactor) * 100)}% and make the bitten miss ${miss * 100}% of its blows on you for ${seconds}s.`,
  cooldown: 0,
  passive: true,
  color: '#6b8e23',
  icon: dotaIcon('broodmother_incapacitating_bite'),
  cast() {
    return 'Incapacitating Bite is passive'
  },
  modifyAttack(amount) {
    return amount + bonus
  },
  attackHit(target, ctx) {
    slow(target.entity, seconds, slowFactor)
    bitten.set(target.entity, ctx.now + seconds)
    poisoned.mark(target.entity, target.position, ctx.now + seconds)
  },
  incoming(amount, hit) {
    if (!hit.attacker || now() >= (bitten.get(hit.attacker) ?? 0)) return amount
    return Math.random() < miss ? 0 : amount
  },
  frame(ctx) {
    poisoned.sweep(ctx.now)
    for (const [entity, until] of bitten) if (ctx.now >= until) bitten.delete(entity)
  },
  dispose() {
    poisoned.clear()
    bitten.clear()
  },
}
