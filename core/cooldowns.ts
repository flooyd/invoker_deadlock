// Per-player cooldowns keyed by name, on the game clock.
import { now } from './clock'

/**
 * cooldownRules switches every hero's cooldowns off for testing. While off,
 * start does nothing, so every ability is always ready. /cooldowns on|off
 * flips it; it starts off while the spells are being tuned.
 */
export const cooldownRules = { off: true }

export class Cooldowns {
  private readonly ends = new Map<string, number>()

  /** ready reports whether key's cooldown has ended. */
  ready(key: string): boolean {
    return cooldownRules.off || now() >= (this.ends.get(key) ?? 0)
  }

  /** start begins key's cooldown of seconds (unless cooldowns are off). */
  start(key: string, seconds: number): void {
    if (cooldownRules.off) return
    this.ends.set(key, now() + seconds)
  }

  /** remaining is the seconds left on key's cooldown, 0 when ready. */
  remaining(key: string): number {
    if (cooldownRules.off) return 0
    return Math.max(0, (this.ends.get(key) ?? 0) - now())
  }

  /** reset ends every cooldown. */
  reset(): void {
    this.ends.clear()
  }
}
