// Room, sight and routes from line traces. Modlock has no nav-mesh query or
// hull trace (v0.1.116: `trace` is a line), so a body is a few lines: rays
// out from where it stands (walls), up from its feet (a roof), down at its
// edge (footing), and a walk is checked one step at a time along the floor.
//
// The cinema uses it to stand its cast in the open (standSpot), keep the
// camera's view of its subject clear (sees), and walk its puppets around
// what is in the way, or stop them at it (route, reach). Puppets are
// non-solid props, and unit bodies are excluded, so nothing here sees heroes.
import { Layers, trace, type TraceHit, type Vector } from 'modlock'

import { floorAt } from './aim'
import { add, clamp, flat, forward, scale, sub } from './math'

/** bodies are heroes' and units' collision: never an obstacle here. */
const bodies = Layers.npc | Layers.player | Layers.hero | Layers.trooper
/** walls are what stop a walker (the map, solid props, and the walls that only stop heroes). */
const walls = Layers.solid | Layers.playerClip
/** sight is what hides one point from another (player clips are invisible). */
const sight = Layers.solid

/** Body is the space a hero takes: radius round its feet, height up to the top of its head. */
export interface Body {
  readonly radius: number
  readonly height: number
}

/** bodyOf is about the body of a hero whose face is faceHeight above its feet (cinema/showcase.ts faceHeights). */
export function bodyOf(faceHeight = 60): Body {
  return { radius: clamp(Math.round(faceHeight * 0.42), 22, 64), height: Math.round(faceHeight * 1.2) }
}

const up = (v: Vector, z: number): Vector => ({ x: v.x, y: v.y, z: v.z + z })
/** spent counts traces; a route search stops when it passes its budget (a frame's worth). */
let spent = 0
const ray = (start: Vector, end: Vector, layers: bigint, ignore: readonly number[]): TraceHit | undefined => {
  spent++
  return trace({ start, end, layers, exclude: bodies, ...(ignore.length ? { ignore } : {}) })
}

/** sees reports whether nothing solid stands between a and b (the camera and a face). */
export function sees(a: Vector, b: Vector, ignore: readonly number[] = []): boolean {
  return !ray(a, b, sight, ignore)
}

/** blockedAt is where the line from a to b first meets something solid (undefined when clear). */
export function blockedAt(a: Vector, b: Vector, ignore: readonly number[] = []): Vector | undefined {
  const hit = ray(a, b, sight, ignore)
  return hit ? (hit.startSolid ? a : hit.position) : undefined
}

const compass = Array.from({ length: 8 }, (_, i) => forward({ pitch: 0, yaw: i * 45, roll: 0 }))

/**
 * roomAt reports whether body fits standing at feet (a point on the floor):
 * no wall within its radius at its knees or chest, no roof over its head, and
 * floor under its edge all round (not half off a ledge or the bridge's side).
 */
export function roomAt(feet: Vector, body: Body, ignore: readonly number[] = []): boolean {
  const top = up(feet, body.height)
  const roof = ray(up(feet, 12), top, walls, ignore)
  if (roof) return false
  for (const z of [20, Math.max(36, body.height * 0.6)]) {
    const c = up(feet, z)
    for (const d of compass) if (ray(c, add(c, scale(d, body.radius)), walls, ignore)) return false
  }
  for (let i = 0; i < 8; i += 2) {
    const f = floorAt(add(feet, scale(compass[i], body.radius * 0.8)), 30, 40)
    if (!f || Math.abs(f.z - feet.z) > 30) return false
  }
  return true
}

export interface SpotOptions {
  /** search is how far from the wanted spot to look (default 300). */
  readonly search?: number
  /** level keeps to floors within tolerance of this height (the bridge deck, not the street under it). */
  readonly level?: number
  readonly tolerance?: number
  /**
   * views are eyes that should see the spot's face (face: height over the
   * feet). A spot every eye sees wins; else the clear spot most see.
   */
  readonly views?: (feet: Vector) => readonly Vector[]
  readonly face?: number
  readonly ignore?: readonly number[]
  /**
   * within is a point in the room the spot must belong to (the stage's
   * middle, who a hero faces): the spot must see it at head height or above.
   * A floor behind a wall or under an overhang (a nook outside the Roshan
   * pit's walls) is open by roomAt but not in the room.
   */
  readonly within?: Vector
}

/** candidates are spots round want, nearest first: rings 30 apart, 12 to a ring. */
function* candidates(want: Vector, search: number): Generator<Vector> {
  yield want
  for (let r = 30; r <= search; r += r < 120 ? 30 : 45) {
    const n = r < 90 ? 8 : 12
    for (let i = 0; i < n; i++) yield add(want, scale(forward({ pitch: 0, yaw: (360 / n) * i + r, roll: 0 }), r))
  }
}

/**
 * standSpot finds where body can stand near want: the nearest spot with room
 * (roomAt), on a floor near `level` if set, seen from every view if given. It
 * returns want's own floor (or want) when nothing near is clear.
 */
export function standSpot(want: Vector, body: Body, o: SpotOptions = {}): Vector {
  const { search = 300, tolerance = 60, ignore = [] } = o
  // Score: in the room (within) counts most, then how many views see it; the nearest best wins.
  let best: { at: Vector; score: number } | undefined
  let tried = 0
  for (const c of candidates(want, search)) {
    // Keep the search bounded (each candidate is about twenty traces).
    if (++tried > 90) break
    const at = floorAt(up(c, 0), 80, o.level !== undefined ? Math.max(120, c.z - o.level + tolerance) : 200)
    if (!at) continue
    if (o.level !== undefined && Math.abs(at.z - o.level) > tolerance) continue
    if (!roomAt(at, body, ignore)) continue
    const room = !o.within || inRoom(at, o.within, body, ignore)
    const face = up(at, o.face ?? body.height * 0.8)
    const eyes = o.views?.(at) ?? []
    const seen = eyes.filter((e) => sees(face, e, ignore)).length
    if (room && seen === eyes.length) return at
    const score = (room ? 1000 : 0) + seen
    if (!best || score > best.score) best = { at, score }
  }
  return best?.at ?? floorAt(want, 80, 200) ?? want
}

/** inRoom: from feet, the point `within` is in sight at head height, or higher (over a low wall). */
function inRoom(feet: Vector, within: Vector, body: Body, ignore: readonly number[]): boolean {
  for (const z of [body.height, body.height + 90]) if (!ray(up(feet, z), up(within, z), sight, ignore)) return true
  return false
}

/** step is how far apart a walk's floor is sampled. */
const stepLength = 50
/** A walker climbs at most climb and drops at most drop between samples. */
const climb = 40
const drop = 60

/**
 * reach follows the floor from `from` toward `to` and returns how far it
 * can go: to `to` when nothing is in the way, else the last floor sample
 * before a wall (at knees, chest, or either shoulder), a step too high, or
 * a drop (a ledge, the bridge's side).
 */
export function reach(from: Vector, to: Vector, body: Body, ignore: readonly number[] = []): Vector {
  const d = sub(to, from)
  const len = Math.hypot(d.x, d.y)
  if (len < 1) return from
  const dir = flat(d)
  const side = { x: -dir.y, y: dir.x, z: 0 }
  const chest = Math.max(36, body.height * 0.6)
  const shoulder = body.radius * 0.75
  const steps = Math.ceil(len / stepLength)
  let at = from
  for (let i = 1; i <= steps; i++) {
    const k = Math.min(len, i * stepLength)
    const flatNext = add(from, scale(dir, k))
    const next = floorAt({ ...flatNext, z: at.z }, climb, drop)
    if (!next) return at
    // At the end the body's front edge leads: look half a radius past it.
    const lead = scale(dir, i === steps ? body.radius * 0.5 : 0)
    // Level rays over the higher of the two floors: a stair or ramp between
    // them (a climb of up to 40) is no wall; only something taller is.
    const top = Math.max(at.z, next.z)
    const level = (v: Vector, z: number): Vector => ({ x: v.x, y: v.y, z: top + z })
    const knee = 22
    if (ray(level(at, knee), level(add(next, lead), knee), walls, ignore)) return at
    if (ray(level(at, chest), level(add(next, lead), chest), walls, ignore)) return at
    for (const s of [shoulder, -shoulder]) {
      const o = scale(side, s)
      if (ray(level(add(at, o), knee), level(add(add(next, o), lead), knee), walls, ignore)) return at
    }
    at = next
  }
  return at
}

/** clearPath reports whether body can walk straight from `from` to `to`. */
export function clearPath(from: Vector, to: Vector, body: Body, ignore: readonly number[] = []): boolean {
  const got = reach(from, to, body, ignore)
  return Math.hypot(got.x - to.x, got.y - to.y) < 2
}

/**
 * route is how body walks from `from` to `to`: the corners to pass, ending
 * at `to` or, when nothing gets there, as near as a straight walk goes
 * (stopping at the wall, not through it). It tries the straight line, then
 * one corner out to either side of what blocks it, then two.
 */
export function route(from: Vector, to: Vector, body: Body, ignore: readonly number[] = []): Vector[] {
  const end = floorAt(to, 60, 160) ?? to
  const straight = reach(from, end, body, ignore)
  const short = Math.hypot(straight.x - end.x, straight.y - end.y)
  if (short < 2) return [end]
  // Stopped a step from the end (the end is against a wall): near enough, no detour.
  if (short <= stepLength + 2) return [straight]
  const d = sub(end, from)
  const len = Math.hypot(d.x, d.y)
  const dir = flat(d)
  const side = { x: -dir.y, y: dir.x, z: 0 }
  // Corners beside the blockage, out to either side, nearer first.
  const block = Math.hypot(straight.x - from.x, straight.y - from.y)
  const corners: Vector[] = []
  for (const out of [90, 160, 240, 330]) {
    for (const s of [1, -1]) {
      for (const along of [block + body.radius * 2, block * 0.5, Math.min(len, block + 160)]) {
        const p = add(add(from, scale(dir, along)), scale(side, s * out))
        const f = floorAt({ ...p, z: from.z }, 80, 160)
        if (f) corners.push(f)
      }
    }
  }
  let tries = 0
  const budget = spent + 500
  for (const c of corners) {
    if (++tries > 24 || spent > budget) break
    if (!clearPath(from, c, body, ignore)) continue
    if (clearPath(c, end, body, ignore)) return [c, end]
    // A second corner from there, straight on past the blockage.
    const past = reach(c, end, body, ignore)
    if (Math.hypot(past.x - c.x, past.y - c.y) > 40) {
      const c2 = past
      for (const s of [1, -1]) {
        const p = floorAt(add(c2, scale(side, s * 120)), 80, 160)
        if (p && clearPath(c2, p, body, ignore) && clearPath(p, end, body, ignore)) return [c, c2, p, end]
      }
    }
  }
  return [straight]
}

/** pathLength is the level length of walking from `from` through points. */
export function pathLength(from: Vector, points: readonly Vector[]): number {
  let total = 0
  let at = from
  for (const p of points) {
    total += Math.hypot(p.x - at.x, p.y - at.y)
    at = p
  }
  return total
}
