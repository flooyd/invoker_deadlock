// What a spell is, for any hero. A spell is a plain object with a cast
// function; heroes decide which key casts which spell.
import type { Player } from 'modlock'

import { dealDamage } from '../core/hits'

import type { HeroContext } from './hero'

/** SpellContext is a HeroContext plus what spells need about the caster. */
export interface SpellContext extends HeroContext {
  /** team is the caster's team; spells hit everyone else. */
  readonly team: number
  /** playAnim plays a one-shot sequence on the hero's custom model, if it has one. */
  playAnim(sequence: string, seconds: number): void
}

/** Spell is one castable ability; C is the context its hero passes (default: SpellContext). */
export interface Spell<C extends SpellContext = SpellContext> {
  readonly id: string
  readonly name: string
  /** cooldown is in seconds. */
  readonly cooldown: number
  /** anim is the model sequence to play as it casts, and for how long. */
  readonly anim?: string
  readonly animSeconds?: number
  /** color tints its HUD slot. */
  readonly color: string
  /** icon is its HUD picture: dotaIcon('<dota ability name>') or a file:// path. Without one the slot shows the name. */
  readonly icon?: string
  /** short is a one-line description for /combos. */
  readonly short: string
  /** cast does the spell. It returns true when it went off, or why it didn't (no cooldown then). */
  cast(ctx: C): true | string
}

/** Tally is what one damage source has dealt since the last reset. */
export interface Tally {
  hits: number
  total: number
  /** victims counts distinct units hit. */
  victims: Set<number>
}

const tallies = new Map<string, Tally>()

/** damageTally lists damage dealt per source ("Chaos Meteor burn", ...) since resetTally. */
export function damageTally(): ReadonlyMap<string, Tally> {
  return tallies
}

export function resetTally(): void {
  tallies.clear()
}

/** tallyReport is one line per source: name hits/units/total. */
export function tallyReport(): string[] {
  return [...tallies].map(([source, t]) => `${source}: ${t.hits} hits on ${t.victims.size} units, ${Math.round(t.total)} dmg`)
}

/**
 * hurt deals amount damage to victim credited to the player's current hero,
 * so kills give souls and the game's hit feedback plays. The hero is read at
 * the moment of the hit, as a delayed spell may land after a respawn. source
 * names the spell part for the damage tally (/dmg, self-test).
 */
export function hurt(player: Player, victim: number, amount: number, source = 'other'): void {
  const attacker = player.pawn()?.entity
  dealDamage({ victim, amount: Math.round(amount), kind: /attack/i.test(source) ? 'attack' : 'spell', ...(attacker ? { attacker } : {}) })
  let t = tallies.get(source)
  if (!t) tallies.set(source, (t = { hits: 0, total: 0, victims: new Set() }))
  t.hits++
  t.total += Math.round(amount)
  t.victims.add(victim)
}
