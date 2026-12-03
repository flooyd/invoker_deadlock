// Mana Break: a passive. Each of Anti-Mage's blows burns an enemy's mana and
// deals 65% of what it burned as damage; a unit burned dry is slowed too.
//
// Deadlock's units have no mana, so every enemy gets a pool of 750 the mod
// keeps for it, refilling 10 a second. Each hit burns 40 + 4.5% of that
// (74 from a full pool) and deals 65% of it on top of the blow; once a pool
// is empty, hits slow by 35% for 1.75 s. Mana Void reads the same pools.
// Dota's top level: 40 + 4.5% of max mana a hit, 65% as damage, the slow
// on an empty target. The look is Dota's antimage_manabreak_slow where it
// lands, with ManaBreak (ManaBreak.LowMana on an empty one).
import { now } from '../../../core/clock'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { slow } from '../../../core/status'
import { dotaIcon } from '../../../hud/icons'
import type { SimpleSpell } from '../../simple'

export const manaPool = 750
const refill = 10
const flat = 40
const share = 0.045
const asDamage = 0.65
const burnFx = dotaFx('particles/units/heroes/hero_antimage/antimage_manabreak_slow.vpcf', 'particles/abilities/melee/melee_impact_heavy.vpcf')
const SOUND = {
  burn: dotaSound('Hero_Antimage.ManaBreak', ''),
  empty: dotaSound('Hero_Antimage.ManaBreak.LowMana', ''),
}

/** pools are each unit's pretend mana and when it was last read. */
const pools = new Map<number, { mana: number; at: number }>()

/** manaOf is a unit's pretend mana now (full if never burned). */
export function manaOf(entity: number): number {
  const p = pools.get(entity)
  if (!p) return manaPool
  return Math.min(manaPool, p.mana + (now() - p.at) * refill)
}

/** burnMana takes up to amount and returns what it took. */
export function burnMana(entity: number, amount: number): number {
  const left = manaOf(entity)
  const took = Math.min(left, amount)
  pools.set(entity, { mana: left - took, at: now() })
  return took
}

export const manaBreak: SimpleSpell = {
  id: 'mana_break',
  name: 'Mana Break',
  short: `Passive: hits burn ${flat} + ${share * 100}% of an enemy's mana (a pool of ${manaPool}) and deal ${asDamage * 100}% of it; empty foes are slowed.`,
  cooldown: 0,
  passive: true,
  color: '#3a7bd5',
  icon: dotaIcon('antimage_mana_break'),
  cast() {
    return true
  },
  modifyAttack(amount, target) {
    const took = burnMana(target.entity, flat + share * manaPool)
    play(burnFx, target.position, { parent: target.entity, points: { 1: target.position }, seconds: 1 })
    if (took <= 0) {
      slow(target.entity, 1.75, 0.65)
      sound(target.entity, SOUND.empty)
      return amount
    }
    sound(target.entity, SOUND.burn)
    return amount + took * asDamage
  },
}
