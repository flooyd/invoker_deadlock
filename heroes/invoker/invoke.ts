// Invoke: turn the three held orbs into a spell. The newest invoked spell
// takes slot 1 and pushes the old slot 1 to slot 2; invoking the spell already
// in slot 2 just swaps them (as in Dota, nothing is lost).
import { comboKey } from './orbs'
import type { InvokerSpell } from './context'
import { alacrity } from './spells/alacrity'
import { chaosMeteor } from './spells/chaos_meteor'
import { coldSnap } from './spells/cold_snap'
import { deafeningBlast } from './spells/deafening_blast'
import { emp } from './spells/emp'
import { forgeSpirit } from './spells/forge_spirit'
import { ghostWalk } from './spells/ghost_walk'
import { iceWall } from './spells/ice_wall'
import { sunStrike } from './spells/sun_strike'
import { tornado } from './spells/tornado'

/** combos maps each orb combination (in any order) to its spell. */
export const combos: ReadonlyArray<readonly [string, InvokerSpell]> = [
  ['QQQ', coldSnap],
  ['QQW', ghostWalk],
  ['QQE', iceWall],
  ['WWW', emp],
  ['WWQ', tornado],
  ['WWE', alacrity],
  ['EEE', sunStrike],
  ['EEQ', forgeSpirit],
  ['EEW', chaosMeteor],
  ['QWE', deafeningBlast],
]

const byKey = new Map(combos.map(([combo, spell]) => [comboKey(combo), spell]))

/** spellFor returns the spell for sorted orb key (Orbs.key), if any. */
export function spellFor(key: string): InvokerSpell | undefined {
  return byKey.get(key)
}

/** spellById finds a spell by id, for debug commands. */
export function spellById(id: string): InvokerSpell | undefined {
  return combos.map(([, s]) => s).find((s) => s.id === id || s.id.replace('_', '') === id)
}

/** Slots holds the two invoked spells. */
export class Slots {
  private spells: [InvokerSpell | undefined, InvokerSpell | undefined] = [undefined, undefined]

  get(index: 0 | 1): InvokerSpell | undefined {
    return this.spells[index]
  }

  /** invoke puts spell in slot 1, returning false when it was already there. */
  invoke(spell: InvokerSpell): boolean {
    // Slot 2 always becomes the old slot 1, which also covers the swap case.
    const first = this.spells[0]
    if (first === spell) return false
    this.spells = [spell, first]
    return true
  }

  clear(): void {
    this.spells = [undefined, undefined]
  }
}
