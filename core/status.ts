// Crowd control. Each effect does two things:
//   1. applies the game's own modifier where one exists (stun, slow, disarm),
//      so heroes and native NPC AI react to it, and
//   2. records it here, so the mod's own mob AI (mobs/ai.ts), which moves the
//      mobs itself, stops, slows, lifts or pushes them too.
//
// Modifiers used (from scripts/modifiers.vdata, usable by name on any entity):
//   modifier_citadel_stunned  - the game's stun, with its HUD icon
//   modifier_debug_slow       - 50% movement slow
//   modifier_citadel_disarmed - cannot shoot
//   modifier_speed_boost      - Deadlock's sprint boost (haste)
import {
  giveEntityModifier,
  holdModifierState,
  after,
  type Vector,
} from 'modlock'

import { now } from './clock'
import { warnOnce } from './effects'

interface Status {
  stunUntil: number
  /**
   * slows are the slows in force, each with its own end: overlapping slows
   * use the strongest one still running, so a short strong slow doesn't
   * inherit a longer weak one's duration.
   */
  slows: { factor: number; until: number }[]
  /** rootUntil holds the mob in place (speed 0) for the mod's AI. */
  rootUntil: number
  liftUntil: number
  liftStart: number
  pushUntil: number
  push: Vector
  /** disarmUntil stops the mod's AI attacking (Hex, a disarm). */
  disarmUntil: number
  /** taunt forces the mod's AI onto one target until tauntUntil (Duel, Berserker's Call). */
  taunt: number
  tauntUntil: number
}

const statuses = new Map<number, Status>()

/**
 * immuneUntil: spell immunity (Black King Bar). An immune entity shrugs off
 * every effect here (stun, slow, root, silence, disarm, taunt, lift, push)
 * and the mod's spell damage (core/hits.ts).
 */
const immuneUntil = new Map<number, number>()

/** spellImmune makes the entity spell immune for seconds, and ends what holds it now (cleanse). */
export function spellImmune(entity: number, seconds: number): void {
  immuneUntil.set(entity, Math.max(immuneUntil.get(entity) ?? 0, now() + seconds))
  cleanse(entity)
}

export function isSpellImmune(entity: number): boolean {
  return now() < (immuneUntil.get(entity) ?? 0)
}

function statusOf(entity: number): Status {
  let s = statuses.get(entity)
  if (!s) {
    s = {
      stunUntil: 0,
      slows: [],
      rootUntil: 0,
      liftUntil: 0,
      liftStart: 0,
      pushUntil: 0,
      push: { x: 0, y: 0, z: 0 },
      disarmUntil: 0,
      taunt: 0,
      tauntUntil: 0,
    }
    statuses.set(entity, s)
  }
  return s
}

/** stun stops the entity for seconds. */
export function stun(entity: number, seconds: number): void {
  if (isSpellImmune(entity)) return
  const s = statusOf(entity)
  s.stunUntil = Math.max(s.stunUntil, now() + seconds)
  if (!giveEntityModifier(entity, 'modifier_citadel_stunned', seconds)) {
    // Fall back to holding the bare state for the duration.
    warnOnce('modifier_citadel_stunned refused; holding MODIFIER_STATE_STUNNED instead')
    holdModifierState(entity, 'MODIFIER_STATE_STUNNED', true)
    after(seconds, () => {
      if (now() >= statusOf(entity).stunUntil - 0.01) {
        holdModifierState(entity, 'MODIFIER_STATE_STUNNED', false)
      }
    })
  }
}

/** slow multiplies the entity's speed by factor (0.4 = 60% slow) for seconds. */
export function slow(entity: number, seconds: number, factor: number): void {
  if (isSpellImmune(entity)) return
  const s = statusOf(entity)
  const t = now()
  s.slows = s.slows.filter((x) => x.until > t)
  const until = t + seconds
  // A refresh of the same strength (Rot, Ice Wall each tick) extends that slow.
  const same = s.slows.find((x) => x.factor === factor)
  if (same) same.until = Math.max(same.until, until)
  else s.slows.push({ factor, until })
  giveEntityModifier(entity, 'modifier_debug_slow', seconds)
}

/** disarm stops the entity shooting for seconds. */
export function disarm(entity: number, seconds: number): void {
  if (isSpellImmune(entity)) return
  const s = statusOf(entity)
  s.disarmUntil = Math.max(s.disarmUntil, now() + seconds)
  giveEntityModifier(entity, 'modifier_citadel_disarmed', seconds)
}

/** isDisarmed reports whether the mod disarmed the entity (the mob AI holds its attacks). */
export function isDisarmed(entity: number): boolean {
  return now() < (statuses.get(entity)?.disarmUntil ?? 0)
}

/** taunt makes a mob attack onto (and nothing else) for seconds, while onto lives. */
export function taunt(entity: number, onto: number, seconds: number): void {
  if (isSpellImmune(entity)) return
  const s = statusOf(entity)
  s.taunt = onto
  s.tauntUntil = now() + seconds
}

/** tauntedBy is the entity a mob is forced to attack now, if any. */
export function tauntedBy(entity: number): number | undefined {
  const s = statuses.get(entity)
  return s && now() < s.tauntUntil ? s.taunt : undefined
}

/** endTaunt lets a mob choose its own target again. */
export function endTaunt(entity: number): void {
  const s = statuses.get(entity)
  if (s) s.tauntUntil = 0
}

/**
 * haste gives Deadlock's speed boost for seconds (Press The Attack, Warpath).
 * giveEntityModifier takes the standalone modifier where player.holdModifier
 * refuses it (NOTES.md); call again to extend.
 */
export function haste(entity: number, seconds: number): void {
  if (!giveEntityModifier(entity, 'modifier_speed_boost', seconds)) warnOnce('modifier_speed_boost refused; no haste')
}

/** lift holds a mob in the air for seconds (mob AI animates it); also stuns it. */
export function lift(entity: number, seconds: number): void {
  if (isSpellImmune(entity)) return
  const s = statusOf(entity)
  s.liftStart = now()
  s.liftUntil = now() + seconds
  stun(entity, seconds)
}

/** push slides a mob along velocity (units/second) for seconds. */
export function push(entity: number, velocity: Vector, seconds: number): void {
  if (isSpellImmune(entity)) return
  const s = statusOf(entity)
  s.push = velocity
  s.pushUntil = now() + seconds
}

/** isStunned reports whether the mod stunned the entity and the stun hasn't ended. */
export function isStunned(entity: number): boolean {
  return now() < (statuses.get(entity)?.stunUntil ?? 0)
}

/** speedFactor is the mob's current speed multiplier from slows and roots (0 = rooted). */
export function speedFactor(entity: number): number {
  const s = statuses.get(entity)
  if (!s) return 1
  const t = now()
  if (t < s.rootUntil) return 0
  let k = 1
  for (const x of s.slows) if (t < x.until && x.factor < k) k = x.factor
  return k
}

/** liftHeight is how high a lifted mob floats now, or 0 when it isn't lifted. */
export function liftHeight(entity: number): number {
  const s = statuses.get(entity)
  if (!s || now() >= s.liftUntil) return 0
  const span = s.liftUntil - s.liftStart
  const t = (now() - s.liftStart) / span
  // Rise fast, spin at the top, drop at the end.
  const rise = Math.min(t / 0.2, 1)
  const fall = Math.min((1 - t) / 0.15, 1)
  return 160 * Math.min(rise, fall) + 12 * Math.sin(now() * 9)
}

/** pushVelocity is the slide the mob is under now, if any. */
export function pushVelocity(entity: number): Vector | undefined {
  const s = statuses.get(entity)
  return s && now() < s.pushUntil ? s.push : undefined
}

/** forget drops what the mod knows about an entity that is gone. */
export function forget(entity: number): void {
  statuses.delete(entity)
}

/** forgetAll clears every status, as when the world reloads. */
export function forgetAll(): void {
  statuses.clear()
}

/** holds tracks timed modifier-state holds: entity -> state -> until. */
const holds = new Map<number, Map<string, number>>()

/**
 * holdFor holds a modifier state (MODIFIER_STATE_IMMOBILIZED, _SILENCED,
 * _INVULNERABLE, ...) on an entity for seconds; overlapping holds extend it.
 */
export function holdFor(entity: number, state: string, seconds: number): void {
  let mine = holds.get(entity)
  if (!mine) holds.set(entity, (mine = new Map()))
  const until = now() + seconds
  if ((mine.get(state) ?? 0) >= until) return
  mine.set(state, until)
  holdModifierState(entity, state, true)
  after(seconds, () => {
    const at = holds.get(entity)?.get(state) ?? 0
    if (now() >= at - 0.01) {
      holds.get(entity)?.delete(state)
      holdModifierState(entity, state, false)
    }
  })
}

/** root holds the entity in place (it can still attack and cast) for seconds. */
export function root(entity: number, seconds: number): void {
  if (isSpellImmune(entity)) return
  const s = statusOf(entity)
  s.rootUntil = Math.max(s.rootUntil, now() + seconds)
  holdFor(entity, 'MODIFIER_STATE_IMMOBILIZED', seconds)
}

/** silence stops the entity casting for seconds. */
export function silence(entity: number, seconds: number): void {
  if (isSpellImmune(entity)) return
  holdFor(entity, 'MODIFIER_STATE_SILENCED', seconds)
}

/**
 * cleanse is a strong dispel as far as the mod can reach (Press The Attack):
 * the mod's stuns, slows, roots and silences on the entity end now. A game
 * modifier already given (modifier_citadel_stunned on a hero) runs out on its
 * own: modlock can give modifiers, not take them away.
 */
export function cleanse(entity: number): void {
  const s = statuses.get(entity)
  if (s) {
    s.stunUntil = 0
    s.slows = []
    s.rootUntil = 0
    s.disarmUntil = 0
  }
  const mine = holds.get(entity)
  if (!mine) return
  for (const state of [...mine.keys()]) {
    mine.delete(state)
    holdModifierState(entity, state, false)
  }
}
