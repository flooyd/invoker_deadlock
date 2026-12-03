// Invoker's three orb slots. Pressing an orb key adds it on the right; the
// oldest drops off the left when a fourth arrives. Each orb also grants a
// passive while it's held (see index.ts).
export type Orb = 'Q' | 'W' | 'E'

export const orbNames: Record<Orb, string> = { Q: 'Quas', W: 'Wex', E: 'Exort' }
export const orbColors: Record<Orb, string> = { Q: '#3fb7ff', W: '#d35cff', E: '#ff9a2e' }

export class Orbs {
  private slots: Orb[] = []
  private changes = 0

  /** add puts orb on the newest end, dropping the oldest past three. */
  add(orb: Orb): void {
    this.slots.push(orb)
    if (this.slots.length > 3) this.slots.shift()
    this.changes++
  }

  /** version counts changes (one per add), so the floating orbs know what moved. */
  get version(): number {
    return this.changes
  }

  /** list is the orbs, oldest first. */
  get list(): readonly Orb[] {
    return this.slots
  }

  /** count is how many of orb are held. */
  count(orb: Orb): number {
    return this.slots.filter((o) => o === orb).length
  }

  /** key is the orbs sorted, so QQE, QEQ and EQQ all read 'EQQ'; empty until three are held. */
  get key(): string {
    return this.slots.length === 3 ? comboKey(this.slots.join('')) : ''
  }

  clear(): void {
    this.slots = []
    this.changes += 2 // more than one step: the display rebuilds all three
  }
}

/** comboKey sorts a combo's letters, making combos order-independent. */
export function comboKey(combo: string): string {
  return [...combo.toUpperCase()].sort().join('')
}
