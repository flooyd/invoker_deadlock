// Shot and layout builders clips share. Each returns a Shot (a pose for how
// long the camera has held it) or the cast's marks.
import type { Vector } from 'modlock'

import { floorAt } from '../core/aim'
import { now } from '../core/clock'
import { add, forward, lerp, scale, sub } from '../core/math'
import { bodyOf, standSpot } from '../core/nav'
import { type CastMember, faceOf, type Scene, type Shot } from './clip'
import { frameSpot } from './framing'
import type { Pose } from './shot'
import type { Mark, Stage } from './stage'

const up = (v: Vector, z: number): Vector => ({ x: v.x, y: v.y, z: v.z + z })
const around = (yaw: number, r: number): Vector => scale(forward({ pitch: 0, yaw, roll: 0 }), r)

/**
 * ellipse stands the cast around the stage's centre, in order, starting at
 * `first` degrees from the stage's yaw and going anticlockwise, on an ellipse
 * `across` wide (across the yaw) and `along` deep, each facing the centre.
 */
export function ellipse(across: number, along: number, first = 0) {
  return (stage: Stage, cast: readonly CastMember[]): ReadonlyMap<string, Mark> => {
    const marks = new Map<string, Mark>()
    const fwd = forward({ pitch: 0, yaw: stage.yaw, roll: 0 })
    const side = forward({ pitch: 0, yaw: stage.yaw - 90, roll: 0 })
    cast.forEach((c, i) => {
      const a = ((first + (360 / cast.length) * i) * Math.PI) / 180
      const spot = add(stage.center, add(scale(fwd, Math.cos(a) * along), scale(side, -Math.sin(a) * across)))
      const at = standSpot(floorAt(up(spot, 0), 120, 240) ?? spot, bodyOf(c.height), { search: 80, level: stage.center.z, tolerance: 80 })
      const d = sub(stage.center, at)
      marks.set(c.id, { at, yaw: (Math.atan2(d.y, d.x) * 180) / Math.PI })
    })
    return marks
  }
}

export interface PortraitOptions {
  /** distance from the face at the start, closing at push units a second down to closest. */
  readonly distance?: number
  readonly push?: number
  readonly closest?: number
  /** side swings the camera off the hero's facing, in degrees (a three-quarter view). */
  readonly side?: number
  /** low puts the eye this far under the face, looking up a little (heroic). */
  readonly low?: number
  readonly fov?: number
}

/** portrait frames a cast member's face from in front, pushing in slowly while held. */
export function portrait(who: string, o: PortraitOptions = {}): Shot {
  const { distance = 150, push = 6, closest = 110, side = 16, low = 10, fov = 50 } = o
  return (scene, held) => {
    const m = scene.marks.get(who)
    const face = faceOf(scene, who)
    const d = Math.max(closest, distance - push * held)
    const eye = add(face, around((m?.yaw ?? 0) + side, d))
    return { eye: up(eye, -low), look: face, fov }
  }
}

export interface WideOptions {
  /** bearing is where the camera stands, in degrees from the stage's yaw (180: behind it). */
  readonly bearing?: number
  readonly distance?: number
  readonly height?: number
  /** spin is how many degrees a second the camera circles while held. */
  readonly spin?: number
  /** aim is how high above the centre it looks. */
  readonly aim?: number
  readonly fov?: number
}

/** wide looks at the stage's centre from far and high, circling slowly while held. */
export function wide(o: WideOptions = {}): Shot {
  const { bearing = 180, distance = 520, height = 300, spin = 3, aim = 30, fov = 70 } = o
  return (scene, held) => {
    const c = scene.stage.center
    return { eye: up(add(c, around(scene.stage.yaw + bearing + spin * held, distance)), height), look: up(c, aim), fov }
  }
}

export interface FitOptions {
  /** bearing is where the eye stands round what it frames, in degrees from the stage's yaw (180: behind it); spin turns it degrees a second while held. */
  readonly bearing: number
  readonly spin?: number
  /** pitch is how steeply the camera looks down, in degrees; rise adds degrees a second while held. */
  readonly pitch: number
  readonly rise?: number
  readonly fov: number
  /** room is how far from the middle of the picture (0 to 1 of the way to its edge) the points may come: 0.75. */
  readonly room?: number
  /** near and far bound the eye's distance from the middle of the points. */
  readonly near?: number
  readonly far?: number
  /**
   * still holds the frame where it is until a point comes near the edge (or
   * the points have drawn well in), then eases to a new fit: a battle's still
   * camera that never loses a fighter. Without it the frame follows them.
   */
  readonly still?: boolean
}

/**
 * fit frames every point (the fighters' chests, the Aegis, ...; none: the
 * stage's centre) from a set bearing and angle, as close as it can with all
 * of them inside the picture. The pose carries the points as its subjects,
 * so the framer keeps them all in view (framing.ts). One fit keeps its
 * framing from beat to beat: use the same one for a run of beats that
 * should hold one camera.
 */
export function fit(points: (scene: Scene) => readonly Vector[], o: FitOptions): Shot {
  const { spin = 0, rise = 0, room = 0.75, near = 200, far = 1400, still = false } = o
  let held: { look: Vector; d: number; at: number; easing: boolean } | undefined
  return (scene, time) => {
    const got = points(scene)
    const ps = got.length ? got : [scene.stage.center]
    const dir = forward({ pitch: -(o.pitch + rise * time), yaw: scene.stage.yaw + o.bearing + spin * time, roll: 0 })
    const pose = (look: Vector, d: number): Pose => ({ eye: add(look, scale(dir, d)), look, fov: o.fov, subjects: ps })
    /** spread is how far out the furthest point is in the picture (1: on its edge). */
    const spread = (look: Vector, d: number): number => {
      let most = 0
      for (const p of ps) {
        const s = frameSpot(pose(look, d), p)
        if (!s) return Infinity
        most = Math.max(most, Math.abs(s.x), Math.abs(s.y))
      }
      return most
    }
    const lo = ps.reduce((m, p) => ({ x: Math.min(m.x, p.x), y: Math.min(m.y, p.y), z: Math.min(m.z, p.z) }), ps[0])
    const hi = ps.reduce((m, p) => ({ x: Math.max(m.x, p.x), y: Math.max(m.y, p.y), z: Math.max(m.z, p.z) }), ps[0])
    const look = scale(add(lo, hi), 0.5)
    let d = far
    if (spread(look, far) <= room) {
      let a = near
      let b = far
      if (spread(look, near) <= room) b = near
      for (let i = 0; i < 14 && b - a > 4; i++) {
        const m = (a + b) / 2
        if (spread(look, m) <= room) b = m
        else a = m
      }
      d = b
    }
    const t = now()
    // Not filmed a moment ago (a new beat's first frame, or back from another shot): frame it at once.
    if (!held || t - held.at > 0.5 || t < held.at) {
      held = { look, d, at: t, easing: false }
      return pose(look, d)
    }
    const dt = t - held.at
    held.at = t
    if (!still) held.easing = true
    else if (!held.easing) {
      const s = spread(held.look, held.d)
      held.easing = s > 0.95 || s < room * 0.55
    }
    if (held.easing) {
      const k = 1 - Math.exp(-dt * (still ? 1.8 : 2.5))
      held.look = lerp(held.look, look, k)
      held.d += (d - held.d) * k
      if (still && Math.hypot(held.look.x - look.x, held.look.y - look.y, held.look.z - look.z) < 8 && Math.abs(held.d - d) < 8) held.easing = false
    }
    return pose(held.look, held.d)
  }
}
