// Who can be hit. Spells never ask the game "what's in this sphere" (there is
// no such call); they ask this registry, which knows the mod's own mobs and
// every player's hero. mobs/ registers its units through addTargetSource.
import { pawns, type Vector } from 'modlock'

import { flat, flatDistance, segmentDistance, sub } from './math'

/** Target is one hittable unit. */
export interface Target {
  /** entity is its handle, as damage takes it. */
  readonly entity: number
  /** position is its origin, at its feet. */
  readonly position: Vector
  /** team is its team number. */
  readonly team: number
  /** kind tells mobs from heroes, for effects that treat them differently. */
  readonly kind: 'mob' | 'hero'
}

/** TargetSource lists live targets; it is called at most once per query. */
export type TargetSource = () => readonly Target[]

const sources: TargetSource[] = [
  () =>
    pawns()
      .filter(({ pawn }) => pawn.health > 0)
      .map(({ pawn }) => ({
        entity: pawn.entity,
        position: pawn.position,
        team: pawn.team,
        kind: 'hero' as const,
      })),
]

/** addTargetSource adds a provider of targets, such as the mob spawner. */
export function addTargetSource(source: TargetSource): void {
  sources.push(source)
}

/** enemiesOf lists every live target not on team. */
export function enemiesOf(team: number): Target[] {
  const out: Target[] = []
  for (const source of sources) {
    for (const t of source()) if (t.team !== team) out.push(t)
  }
  return out
}

/** findTarget returns the enemy of team with this entity handle, if any. */
export function findTarget(team: number, entity: number): Target | undefined {
  if (entity === 0) return undefined
  return enemiesOf(team).find((t) => t.entity === entity)
}

/** inRadius lists enemies of team whose feet are within radius of center (level distance, ±300 height). */
export function inRadius(team: number, center: Vector, radius: number): Target[] {
  return enemiesOf(team).filter(
    (t) => flatDistance(t.position, center) <= radius && Math.abs(t.position.z - center.z) < 300,
  )
}

/** Area is a circle on the ground, such as a patch of burning street. */
export interface Area {
  readonly at: Vector
  readonly radius: number
}

/**
 * inAreas lists enemies of team standing in any of the areas, each once
 * however many areas overlap them (same height rule as inRadius).
 */
export function inAreas(team: number, areas: readonly Area[]): Target[] {
  if (areas.length === 0) return []
  return enemiesOf(team).filter((t) =>
    areas.some((a) => flatDistance(t.position, a.at) <= a.radius && Math.abs(t.position.z - a.at.z) < 300),
  )
}

/** nearSegment lists enemies within width of the level segment a-b. */
export function nearSegment(team: number, a: Vector, b: Vector, width: number): Target[] {
  return enemiesOf(team).filter(
    (t) => segmentDistance(t.position, a, b).d <= width && Math.abs(t.position.z - a.z) < 300,
  )
}

/**
 * inCone lists enemies within range of origin and within halfAngle degrees of
 * the level direction dir.
 */
export function inCone(
  team: number,
  origin: Vector,
  dir: Vector,
  range: number,
  halfAngle: number,
): Target[] {
  const d = flat(dir)
  const cos = Math.cos((halfAngle * Math.PI) / 180)
  return enemiesOf(team).filter((t) => {
    const to = sub(t.position, origin)
    const dist = Math.hypot(to.x, to.y)
    if (dist > range || Math.abs(to.z) > 400) return false
    if (dist < 60) return true
    return (to.x * d.x + to.y * d.y) / dist >= cos
  })
}

/**
 * alongRay returns the enemy closest to the ray origin+dir*t whose body lies
 * within tolerance degrees of the ray, up to range: a forgiving "what's under
 * my crosshair" for single-target spells when the trace itself missed.
 */
export function alongRay(
  team: number,
  origin: Vector,
  dir: Vector,
  range: number,
  tolerance: number,
): Target | undefined {
  const cos = Math.cos((tolerance * Math.PI) / 180)
  let best: Target | undefined
  let bestDist = Infinity
  for (const t of enemiesOf(team)) {
    // Aim at the chest, not the feet.
    const to = sub({ ...t.position, z: t.position.z + 50 }, origin)
    const dist = Math.hypot(to.x, to.y, to.z)
    if (dist > range || dist < 1) continue
    const c = (to.x * dir.x + to.y * dir.y + to.z * dir.z) / dist
    if (c >= cos && dist < bestDist) {
      best = t
      bestDist = dist
    }
  }
  return best
}
