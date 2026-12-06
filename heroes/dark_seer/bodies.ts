// Who Dark Seer's friendly spells land on, and where a unit's body is now:
// Ion Shell and Surge go to an ally (a hero, or one of the team's units such
// as his replicas) under the crosshair, else to himself.
import { pawns, type Vector } from 'modlock'

import { allUnits, unitOf } from '../../mobs/ai'
import type { SimpleSpellContext } from '../simple'

/** Friend is a unit on the caster's side a buff can go to. */
export interface Friend {
  readonly entity: number
  readonly position: Vector
  /** hero: a player's hero (AI heroes too); else one of the mod's units. */
  readonly hero: boolean
}

/** bodyAt is where a living hero or mod unit stands now, or undefined once it is gone or dead. */
export function bodyAt(entity: number): Vector | undefined {
  const u = unitOf(entity)
  if (u) return u.diedAt === 0 ? u.position : undefined
  const p = pawns().find(({ pawn }) => pawn.entity === entity)
  return p && p.pawn.health > 0 ? p.pawn.position : undefined
}

/**
 * friendUnderAim is the allied hero (or, with units, the allied unit) nearest
 * the aim line within range and a few degrees, else the caster.
 */
export function friendUnderAim(ctx: SimpleSpellContext, range: number, units: boolean): Friend {
  const eye = ctx.pawn.eyePosition
  const dir = ctx.aim(range).dir
  const me = ctx.pawn.position
  const candidates: Friend[] = pawns()
    .filter(({ pawn }) => pawn.team === ctx.team && pawn.health > 0 && pawn.entity !== ctx.pawn.entity)
    .map(({ pawn }) => ({ entity: pawn.entity, position: pawn.position, hero: true }))
  if (units) {
    for (const u of allUnits()) if (u.team === ctx.team) candidates.push({ entity: u.npc.entity, position: u.position, hero: false })
  }
  let best: Friend | undefined
  let bestAngle = 7
  for (const f of candidates) {
    if (Math.hypot(f.position.x - me.x, f.position.y - me.y) > range * 1.15 + 60) continue
    const d = { x: f.position.x - eye.x, y: f.position.y - eye.y, z: f.position.z + 50 - eye.z }
    const len = Math.hypot(d.x, d.y, d.z)
    const cos = (d.x * dir.x + d.y * dir.y + d.z * dir.z) / Math.max(len, 1)
    const angle = (Math.acos(Math.min(1, cos)) * 180) / Math.PI
    if (angle < bestAngle) {
      best = f
      bestAngle = angle
    }
  }
  return best ?? { entity: ctx.pawn.entity, position: me, hero: true }
}
