// Hits the mod deals itself (spells, unit blows, Roshan) go through
// dealDamage. The game's onDamage never sees the mod's own damage() calls
// (NOTES.md, API facts), so anything that must change every hit a hero takes
// registers a filter here too: the Aegis of the Immortal spending itself on
// a lethal blow, rematch heroes taking a share of each hit. Self-costs (Rot,
// Mist Coil, Tab's health swap) call damage() directly and skip the filters.
import { damage } from 'modlock'

import { isSpellImmune } from './status'

/** HitKind: a spell (Black King Bar stops it) or an attack (a blow, a shot). */
export type HitKind = 'spell' | 'attack'

/** HitFilter returns the amount a hit should deal now (0 or less: none). */
export type HitFilter = (victim: number, amount: number, attacker: number | undefined, kind: HitKind) => number

const filters: HitFilter[] = []

/** addHitFilter adds a filter; they run in the order added. */
export function addHitFilter(f: HitFilter): void {
  filters.push(f)
}

/** dealDamage deals a hit after the filters; false when a filter cancelled it or the game refused it. */
export function dealDamage(o: { victim: number; amount: number; attacker?: number; kind?: HitKind }): boolean {
  let amount = o.amount
  // Spell immunity (Black King Bar): no spell damage.
  if ((o.kind ?? 'spell') === 'spell' && isSpellImmune(o.victim)) return false
  for (const f of filters) {
    amount = f(o.victim, amount, o.attacker, o.kind ?? 'spell')
    if (amount <= 0) return false
  }
  return damage({ victim: o.victim, amount: Math.max(1, Math.round(amount)), ...(o.attacker !== undefined ? { attacker: o.attacker } : {}) })
}
