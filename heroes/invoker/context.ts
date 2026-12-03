// State Invoker's spells share with the hero (buffs that change his gun, his
// invisibility, Cold Snap's targets) and the context they cast with.
import type { WorldObject } from 'modlock'

import type { SpellContext, Spell } from '../spell'

export interface ColdSnapped {
  until: number
  nextProc: number
  debuff?: WorldObject
}

export interface InvokerState {
  /** ghostUntil is when Ghost Walk ends; 0 when not walking. */
  ghostUntil: number
  /** alacrityUntil is when Alacrity's bonus damage ends. */
  alacrityUntil: number
  /** coldSnapped maps each Cold Snapped entity to its debuff. */
  readonly coldSnapped: Map<number, ColdSnapped>
  /** spirits are the Forge Spirits alive for this player, by entity. */
  readonly spirits: Set<number>
}

export interface InvokerContext extends SpellContext {
  readonly state: InvokerState
  /** endGhostWalk ends Ghost Walk early, as attacking or casting does. */
  endGhostWalk(): void
}

export type InvokerSpell = Spell<InvokerContext>

export function newState(): InvokerState {
  return { ghostUntil: 0, alacrityUntil: 0, coldSnapped: new Map(), spirits: new Set() }
}
