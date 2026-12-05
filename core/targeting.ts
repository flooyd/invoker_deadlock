// Who can be hit. Spells never ask the game "what's in this sphere" (there is
// no such call); they ask this registry, which knows the mod's own mobs and
// every player's hero (mobs/ registers its units through addTargetSource),
// and the game's own lane troopers and neutrals (kind 'npc'), found by class.
import { entityPosition, findEntities, pawns, readField, type Vector } from 'modlock'

import { now } from './clock'
import { flat, flatDistance, segmentDistance, sub } from './math'

/** Target is one hittable unit. */
export interface Target {
  /** entity is its handle, as damage takes it. */
  readonly entity: number
  /** position is its origin, at its feet. */
  readonly position: Vector
  /** team is its team number. */
  readonly team: number
  /**
   * kind tells mobs (the mod's units, which its AI moves: push and lift work
   * on them) from heroes and from the game's own troopers and neutrals
   * ('npc': the game moves them, so the mod's push and lift don't).
   */
  readonly kind: 'mob' | 'hero' | 'npc'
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

/**
 * nativeClasses are the game's units a Dota spell may target: lane troopers,
 * jungle neutrals, the Mid Boss. Guardians, Walkers and the base sentries are
 * buildings in Dota's terms, which spells don't hit.
 */
const nativeClasses = ['npc_trooper', 'npc_trooper_neutral', 'npc_super_neutral'] as const

let nativeCache: { at: number; list: Target[] } | undefined

/** owned lists the bodies the mod drives itself (its mobs, dying ones too): never read as the game's. */
const owned: (() => Iterable<number>)[] = []

/** addOwnedBodies registers bodies the mod drives, so natives never reads them. */
export function addOwnedBodies(list: () => Iterable<number>): void {
  owned.push(list)
}

/**
 * natives lists the game's live troopers and neutrals, read once a frame and
 * only when a spell asks. It never reads the mod's own bodies: reading
 * their fields every frame upset the mod's lane creeps (they drifted up
 * the lane mid-fight, 2026-12-05).
 */
function natives(): Target[] {
  const t = now()
  if (nativeCache && nativeCache.at === t) return nativeCache.list
  const mine = new Set<number>()
  for (const list of owned) for (const e of list()) mine.add(e)
  for (const p of pawns()) mine.add(p.pawn.entity)
  const list: Target[] = []
  for (const cls of nativeClasses) {
    for (const entity of findEntities(cls)) {
      if (mine.has(entity)) continue
      const health = readField(entity, 'CBaseEntity', 'm_iHealth', 'int32')
      if (typeof health !== 'number' || health <= 0) continue
      if (readField(entity, 'CBaseEntity', 'm_lifeState', 'uint8') !== 0) continue
      const team = readField(entity, 'CBaseEntity', 'm_iTeamNum', 'uint8')
      const position = entityPosition(entity)?.position
      if (typeof team !== 'number' || !position) continue
      list.push({ entity, position, team, kind: 'npc' })
    }
  }
  nativeCache = { at: t, list }
  return list
}

/**
 * enemiesOf lists every live target not on team (each unit once): the mod's
 * own (heroes, mobs) and, unless withNatives is false, the game's troopers
 * and neutrals (kind 'npc'). The AI (mobs, Roshan, AI heroes) passes false:
 * it never fights the game's units, and skipping them keeps it cheap.
 */
export function enemiesOf(team: number, withNatives = true): Target[] {
  const out: Target[] = []
  const seen = new Set<number>()
  for (const source of sources) {
    for (const t of source()) {
      seen.add(t.entity)
      if (t.team !== team) out.push(t)
    }
  }
  if (!withNatives) return out
  // The game's own units, unless the mod drives that body (its mobs are troopers too).
  for (const t of natives()) if (t.team !== team && !seen.has(t.entity)) out.push(t)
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
 * alongRay returns the enemy whose body lies closest to the ray origin+dir*t
 * (within tolerance degrees of it, or within a body's width at close range),
 * up to range from the origin: a forgiving "what's under my crosshair" for
 * single-target spells when the trace itself missed. A body is its height
 * from the feet to the head, so aiming at a tall unit's head or a short one's
 * feet both count.
 */
export function alongRay(
  team: number,
  origin: Vector,
  dir: Vector,
  range: number,
  tolerance: number,
  accept?: (t: Target) => boolean,
): Target | undefined {
  const len = Math.hypot(dir.x, dir.y, dir.z) || 1
  const d = { x: dir.x / len, y: dir.y / len, z: dir.z / len }
  const tan = Math.tan((Math.min(tolerance, 60) * Math.PI) / 180)
  let best: Target | undefined
  let bestScore = Infinity
  for (const t of enemiesOf(team)) {
    if (accept && !accept(t)) continue
    // The body's axis, feet to head; take its point nearest the ray.
    const low = t.position.z + 15
    const high = t.position.z + (t.kind === 'hero' ? 80 : 130)
    let found: { along: number; miss: number } | undefined
    for (let i = 0; i <= 4; i++) {
      const z = low + ((high - low) * i) / 4
      const to = { x: t.position.x - origin.x, y: t.position.y - origin.y, z: z - origin.z }
      const along = to.x * d.x + to.y * d.y + to.z * d.z
      if (along <= 1) continue
      const miss = Math.hypot(to.x - d.x * along, to.y - d.y * along, to.z - d.z * along)
      if (!found || miss < found.miss) found = { along, miss }
    }
    if (!found || found.along > range) continue
    // Within the cone, or within a body's width of the line (close by, a cone is thin).
    const allowed = Math.max(found.along * tan, 45)
    if (found.miss > allowed) continue
    // The best is the one the crosshair is most nearly on; nearer wins ties.
    const score = found.miss / allowed + found.along / (range * 20)
    if (score < bestScore) {
      best = t
      bestScore = score
    }
  }
  return best
}
