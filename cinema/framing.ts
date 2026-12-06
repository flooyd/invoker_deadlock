// Keeps the camera's view of its subject clear. A shot is written for an
// open stage, but a showcase is filmed wherever the player stands and a
// battle's heroes move, so a wall, a pillar or a prop can come between the
// eye and the face it looks at. Every frame the director hands the shot's
// pose here; if something solid hides what it looks at (core/nav.ts `sees`),
// the camera swings round the subject, rises, or as a last resort comes in
// front of the obstacle, the smallest change that clears it. The change
// eases in and out (at a cut it is taken at once), so the camera never
// jumps, and it lets go as soon as the shot's own pose is clear again.
import type { Vector } from 'modlock'

import { blockedAt, sees } from '../core/nav'
import { add, normalize3, rotateFlat, scale, sub } from '../core/math'
import type { Pose } from './shot'

/** Fix is a change to a pose: swing yaw degrees round what it looks at, raise the eye, pull it in (0 to 1 of the way). */
export interface Fix {
  readonly yaw: number
  readonly raise: number
  readonly pull: number
}

const none: Fix = { yaw: 0, raise: 0, pull: 0 }

/** applyFix moves a pose's eye by fix, still looking at the same point. */
export function applyFix(p: Pose, f: Fix): Pose {
  if (f.yaw === 0 && f.raise === 0 && f.pull === 0) return p
  const d = sub(p.eye, p.look)
  const turned = rotateFlat(d, f.yaw)
  const out = { x: turned.x, y: turned.y, z: d.z + f.raise }
  return { ...p, eye: add(p.look, scale(out, 1 - f.pull)) }
}

const above = (v: Vector, z: number): Vector => ({ x: v.x, y: v.y, z: v.z + z })

/**
 * seen reports whether the eye sees what the pose looks at: two of the point
 * and the points 24 under and over it, so a thin pole or a rail across one
 * of them isn't a wall (and a look point sunk in the floor still has the one
 * over it).
 */
function seen(p: Pose): boolean {
  let n = 0
  for (const z of [0, 24, -24]) if (sees(above(p.look, z), p.eye) && ++n >= 2) return true
  return false
}

/** score is how much of its subjects a pose sees: each subject seen, or for a shot of one point, 1 when seen. */
function score(p: Pose, subjects: readonly Vector[] | undefined): number {
  if (!subjects?.length) return seen(p) ? 1 : 0
  let n = 0
  for (const s of subjects) if (sees(s, p.eye)) n++
  return n
}

/** framedCount is how many subjects a pose has in its picture. */
function framedCount(p: Pose, subjects: readonly Vector[] | undefined): number {
  let n = 0
  for (const s of subjects ?? []) if (inFrame(p, s)) n++
  return n
}

/** The fixes tried, smallest change first: swings, then rises (and rises with swings). */
const tries: readonly Fix[] = [
  ...[15, -15, 30, -30, 50, -50].map((yaw) => ({ yaw, raise: 0, pull: 0 })),
  ...[60, 120].flatMap((raise) => [0, 25, -25].map((yaw) => ({ yaw, raise, pull: 0 }))),
  ...[75, -75, 105, -105].map((yaw) => ({ yaw, raise: 40, pull: 0 })),
  { yaw: 0, raise: 220, pull: 0 },
]

const close = (a: Fix, b: Fix): boolean => Math.abs(a.yaw - b.yaw) < 0.5 && Math.abs(a.raise - b.raise) < 1 && Math.abs(a.pull - b.pull) < 0.005

/** Framer is one take's view keeper. */
export class Framer {
  private fix: Fix = none
  private want: Fix = none
  private searched = -Infinity
  private last?: number

  /** reset drops any fix (the camera is flying home). */
  reset(): void {
    this.fix = none
    this.want = none
    this.last = undefined
  }

  /** frame is the pose to show for the shot's pose raw; snap takes the fix at once (a cut). */
  frame(raw: Pose, now: number, snap: boolean): Pose {
    const dt = this.last === undefined ? 0 : Math.max(0, now - this.last)
    this.last = now
    this.want = this.choose(raw, now)
    if (snap) this.fix = this.want
    else if (!close(this.fix, this.want)) {
      const k = 1 - Math.exp(-dt * 4.5)
      const f = this.fix
      const w = this.want
      this.fix = { yaw: f.yaw + (w.yaw - f.yaw) * k, raise: f.raise + (w.raise - f.raise) * k, pull: f.pull + (w.pull - f.pull) * k }
    } else this.fix = this.want
    return applyFix(raw, this.fix)
  }

  /** fixed reports whether the camera is off its shot's own pose now (for the log). */
  get fixed(): boolean {
    return !close(this.fix, none)
  }

  /**
   * choose is the fix this frame wants: none while the shot's own pose sees
   * its subjects; else the fix it has while that still sees more than the
   * shot does; else the smallest change that sees the most (never one that
   * leaves a subject out of the picture the shot had in it). Nothing better:
   * none, the shot as written.
   */
  private choose(raw: Pose, now: number): Fix {
    const subjects = raw.subjects
    const all = subjects?.length || 1
    const base = score(raw, subjects)
    if (base >= all) return none
    const inside = framedCount(raw, subjects)
    const ok = (f: Fix): { p: Pose; s: number } | undefined => {
      const p = applyFix(raw, f)
      if (subjects?.length && framedCount(p, subjects) < inside) return undefined
      const s = score(p, subjects)
      return s > base ? { p, s } : undefined
    }
    if (!close(this.want, none) && ok(this.want)) return this.want
    // Nothing found lately: don't search every frame.
    if (now - this.searched < 0.3) return none
    this.searched = now
    let best = none
    let most = base
    for (const f of tries) {
      const r = ok(f)
      if (r && r.s > most) {
        best = f
        most = r.s
        if (most >= all) return best
      }
    }
    if (most > base) return best
    // In front of whatever blocks it, if that leaves room for a shot.
    const hit = subjects?.length ? undefined : blockedAt(raw.look, raw.eye)
    if (hit) {
      const full = Math.hypot(raw.eye.x - raw.look.x, raw.eye.y - raw.look.y, raw.eye.z - raw.look.z)
      const keep = Math.hypot(hit.x - raw.look.x, hit.y - raw.look.y, hit.z - raw.look.z) - 30
      if (full > 1 && keep >= 90) {
        const pulled: Fix = { yaw: 0, raise: 0, pull: Math.min(0.8, 1 - keep / full) }
        if (ok(pulled)) return pulled
      }
    }
    return none
  }
}

/** subjectSeen is seen() for a clip's own checks (spawn spots, logs). */
export function subjectSeen(eye: Vector, look: Vector): boolean {
  return seen({ eye, look, fov: 60 })
}

const dot = (a: Vector, b: Vector): number => a.x * b.x + a.y * b.y + a.z * b.z

/**
 * frameSpot is where point lands in the picture of pose: x across (-1 left
 * edge, 1 right) and y up (-1 bottom, 1 top), or undefined behind the eye.
 * The frame is taken as 16:9 with fov across it, the narrowest it can be
 * (Source widens a 4:3 fov on a wide screen), so "in" here is in on screen.
 */
export function frameSpot(p: Pose, point: Vector): { x: number; y: number } | undefined {
  const f = normalize3(sub(p.look, p.eye))
  const r = normalize3({ x: f.y, y: -f.x, z: 0 })
  const u = { x: r.y * f.z - r.z * f.y, y: r.z * f.x - r.x * f.z, z: r.x * f.y - r.y * f.x }
  const d = sub(point, p.eye)
  const z = dot(d, f)
  if (z <= 1) return undefined
  const t = Math.tan((p.fov * Math.PI) / 360)
  return { x: dot(d, r) / z / t, y: dot(d, u) / z / (t * (9 / 16)) }
}

/** inFrame reports whether point shows in pose's picture, margin (0 to 1) in from its edges. */
export function inFrame(p: Pose, point: Vector, margin = 0): boolean {
  const s = frameSpot(p, point)
  return !!s && Math.abs(s.x) <= 1 - margin && Math.abs(s.y) <= 1 - margin
}
