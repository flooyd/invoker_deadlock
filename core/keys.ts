// PressFilter turns the host's button events into one press per real key
// press.
//
// Why: modlock hears a press twice, from the game's input hook and from the
// player's command stream, and merges the two only when they land within 2
// ticks (src/wasm/game_services_input.cc, GameServices::Record). Deadlock
// queues commands 2 ticks deep, so the second copy can arrive just outside
// that window: one tap of Quas would add two orbs.
//
// The filter drops a press of a button that is still held (no release seen
// yet), or that comes within `minGap` seconds of the last accepted press of
// the same button, which no human repeats that fast. A press held longer
// than `stuckAfter` is trusted again, in case a release went missing.
export class PressFilter {
  private held = 0n
  private readonly lastPress = new Map<bigint, number>()
  private readonly minGap: number
  private readonly stuckAfter: number

  constructor(minGap = 0.08, stuckAfter = 0.5) {
    this.minGap = minGap
    this.stuckAfter = stuckAfter
  }

  /** filter returns the presses and releases to act on at game time now. */
  filter(pressed: bigint, released: bigint, now: number): { pressed: bigint; released: bigint } {
    let accepted = 0n
    let rest = pressed
    while (rest !== 0n) {
      const bit = rest & -rest
      rest ^= bit
      const last = this.lastPress.get(bit) ?? -Infinity
      const gap = (this.held & bit) !== 0n ? this.stuckAfter : this.minGap
      if (now - last >= gap) {
        accepted |= bit
        this.lastPress.set(bit, now)
      }
      this.held |= bit
    }
    this.held &= ~released
    return { pressed: accepted, released }
  }

  /** reset forgets held buttons, as when the hero respawns. */
  reset(): void {
    this.held = 0n
  }
}
