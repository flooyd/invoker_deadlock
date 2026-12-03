// Helpers the Dota heroes' spells share: picking a unit target under the
// crosshair, where the caster's hand is, ground points in range.
import { damage, pawns, type Player, type Vector } from 'modlock'

import { groundAt } from '../core/aim'
import { add, flat, scale, sub } from '../core/math'
import { alongRay, findTarget, type Target } from '../core/targeting'
import { unitOf } from '../mobs/ai'
import type { SpellContext } from './spell'

/**
 * pickTarget is the enemy a targeted spell (Frostbite, Dismember) goes to:
 * the one under the crosshair, else the one nearest the aim line within
 * tolerance degrees. Undefined when none is in range.
 */
export function pickTarget(ctx: SpellContext, range: number, tolerance = 10): Target | undefined {
  const a = ctx.aim(range + 200)
  const hit = a.entity ? findTarget(ctx.team, a.entity) : undefined
  if (hit && Math.hypot(hit.position.x - ctx.pawn.position.x, hit.position.y - ctx.pawn.position.y) <= range + 60) return hit
  return alongRay(ctx.team, ctx.pawn.eyePosition, a.dir, range, tolerance)
}

/** groundPoint is the floor under the crosshair, pulled in to at most range from the caster. */
export function groundPoint(ctx: SpellContext, range: number): import('modlock').Vector {
  const a = ctx.aim(range)
  const d = sub(a.point, ctx.pawn.position)
  const len = Math.hypot(d.x, d.y)
  const p = len > range ? add(ctx.pawn.position, scale(flat(d), range)) : a.point
  return groundAt(p)
}

/** chest is a unit's chest, where hit effects go. */
export function chest(t: { position: import('modlock').Vector }, up = 50): import('modlock').Vector {
  return { ...t.position, z: t.position.z + up }
}

/** handOf is about where the caster's casting hand is (chest height, forward). */
export function handOf(ctx: SpellContext): import('modlock').Vector {
  const f = flat(ctx.aim(200).dir)
  return add(ctx.pawn.position, add(scale(f, 30), { x: 0, y: 0, z: 62 }))
}

/** vitals is a unit's health now (a hero's or a mob's), or undefined when it is gone. */
export function vitals(entity: number): { health: number; max: number } | undefined {
  const hero = pawns().find(({ pawn }) => pawn.entity === entity)
  if (hero) return { health: hero.pawn.health, max: hero.pawn.maxHealth }
  const s = unitOf(entity)?.npc.read()
  return s ? { health: s.health, max: s.maxHealth } : undefined
}

/** alliedHeroes are the living heroes of team within radius of center (the caster too), with their players, for heals. */
export function alliedHeroes(team: number, center: import('modlock').Vector, radius: number): { player: Player; entity: number; position: import('modlock').Vector }[] {
  return pawns()
    .filter(({ pawn }) => pawn.team === team && pawn.health > 0 && Math.hypot(pawn.position.x - center.x, pawn.position.y - center.y) <= radius)
    .map(({ player, pawn }) => ({ player, entity: pawn.entity, position: pawn.position }))
}

/**
 * hurtSelf takes amount from the caster's own health (Double Edge, Bloodrage's
 * drain) without killing: it stops at 1 health, as Dota's "cannot die from"
 * clauses do.
 */
export function hurtSelf(ctx: SpellContext, amount: number): void {
  const room = ctx.pawn.health - 1
  if (room <= 0 || amount <= 0) return
  damage({ victim: ctx.pawn.entity, amount: Math.round(Math.min(amount, room)) })
}

/**
 * placeAt moves a unit or a hero to a point at once (Reality Rift's pull,
 * Chen's creeps called home): a mob's body and the AI's idea of where it is,
 * or a hero's player. False when the entity is neither.
 */
export function placeAt(entity: number, to: Vector): boolean {
  const u = unitOf(entity)
  if (u) {
    u.position = to
    u.npc.move(to, { pitch: 0, yaw: u.yaw, roll: 0 })
    return true
  }
  const hero = pawns().find(({ pawn }) => pawn.entity === entity)
  if (!hero) return false
  hero.player.teleport(to, hero.pawn.eyeAngles)
  return true
}
