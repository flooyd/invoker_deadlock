// Helpers the Dota heroes' spells share: picking a unit target under the
// crosshair, where the caster's hand is, ground points in range.
import { damage, pawns, readField, type Player, type Vector } from 'modlock'

import { groundAt } from '../core/aim'
import { add, flat, scale, sub } from '../core/math'
import { alongRay, enemiesOf, findTarget, type Target } from '../core/targeting'
import { unitOf } from '../mobs/ai'
import type { SpellContext } from './spell'

/**
 * pickTarget is the enemy a targeted spell (Frostbite, Dismember) goes to:
 * the one under the crosshair, else the one the aim line passes closest to
 * within tolerance degrees (or a body's width, close by). Heroes, the mod's
 * mobs, Roshan, and the game's lane troopers and neutrals all count. Range is
 * level distance from the caster, with some grace (Dota walks into range; a
 * shooter can't). Undefined when none is in range.
 */
export function pickTarget(ctx: SpellContext, range: number, tolerance = 10): Target | undefined {
  const reach = range * 1.15 + 60
  const me = ctx.pawn.position
  const inReach = (t: Target): boolean => Math.hypot(t.position.x - me.x, t.position.y - me.y) <= reach
  // The crosshair's ray starts at the camera, behind and beside the hero.
  const a = ctx.aim(reach + 500)
  const hit = a.entity ? findTarget(ctx.team, a.entity) : undefined
  if (hit && inReach(hit)) return hit
  // The trace stopped on something that isn't a target: a unit's Dota model
  // (it rides the hidden body), or the floor at its feet. The unit standing there counts.
  if (a.hit && !hit) {
    let best: Target | undefined
    let bestD = 90
    for (const t of enemiesOf(ctx.team)) {
      const dz = a.point.z - t.position.z
      if (dz < -30 || dz > 260 || !inReach(t)) continue
      const d = Math.hypot(t.position.x - a.point.x, t.position.y - a.point.y)
      if (d < bestD) {
        best = t
        bestD = d
      }
    }
    if (best) return best
  }
  const back = Math.hypot(a.origin.x - me.x, a.origin.y - me.y)
  return alongRay(ctx.team, a.origin, a.dir, reach + back + 100, tolerance, inReach)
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
  if (s) return { health: s.health, max: s.maxHealth }
  // The game's own troopers and neutrals.
  const health = readField(entity, 'CBaseEntity', 'm_iHealth', 'int32')
  const max = readField(entity, 'CBaseEntity', 'm_iMaxHealth', 'int32')
  return typeof health === 'number' && typeof max === 'number' ? { health, max } : undefined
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
