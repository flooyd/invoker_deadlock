// Camera poses for the cinema: where the eye is, what it looks at, and the
// lens. A clip's shots are functions that return a Pose; the director blends
// from one to the next.
import type { Angles, Vector } from 'modlock'

import { add, forward, scale, sub } from '../core/math'

export interface Pose {
  readonly eye: Vector
  readonly look: Vector
  /** fov is the horizontal field of view in degrees. */
  readonly fov: number
  /**
   * subjects are the points the shot must show (a group shot's fighters),
   * when there is more than the one it looks at: the framer keeps them all
   * in the picture and judges its view by them (framing.ts).
   */
  readonly subjects?: readonly Vector[]
}

/** anglesOf turns a pose into the camera's facing (Source: pitch is positive looking down). */
export function anglesOf(p: Pose): Angles {
  const d = sub(p.look, p.eye)
  const flat = Math.hypot(d.x, d.y)
  return { pitch: (-Math.atan2(d.z, flat) * 180) / Math.PI, yaw: (Math.atan2(d.y, d.x) * 180) / Math.PI, roll: 0 }
}

/** poseFrom is the pose of a camera at eye facing angles (the player's view), looking 500 ahead. */
export function poseFrom(eye: Vector, facing: Angles, fov = 90): Pose {
  return { eye, look: add(eye, scale(forward(facing), 500)), fov }
}

export type Ease = 'inOut' | 'out' | 'in' | 'linear'

/** ease shapes k (0 to 1). inOut is smootherstep: it starts and stops at rest. */
export function ease(k: number, how: Ease = 'inOut'): number {
  const t = Math.min(1, Math.max(0, k))
  switch (how) {
    case 'linear':
      return t
    case 'in':
      return t * t * t
    case 'out':
      return 1 - (1 - t) ** 3
    default:
      return t * t * t * (t * (t * 6 - 15) + 10)
  }
}

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
const lerpV = (a: Vector, b: Vector, k: number): Vector => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) })

/**
 * Path is how the eye travels between poses: 'line' straight, 'orbit'
 * around a centre (the angle, distance and height each blend, so the camera
 * swings around the stage rather than cutting across it), 'cut' at once.
 */
export type Path = 'line' | 'orbit' | 'cut'

/** blend is the pose k (eased already) of the way from a to b. */
export function blend(a: Pose, b: Pose, k: number, path: Path, center: Vector): Pose {
  if (path === 'cut') return k > 0 ? b : a
  const look = lerpV(a.look, b.look, k)
  const fov = lerp(a.fov, b.fov, k)
  if (path === 'line') return { eye: lerpV(a.eye, b.eye, k), look, fov }
  const pa = sub(a.eye, center)
  const pb = sub(b.eye, center)
  const ra = Math.hypot(pa.x, pa.y)
  const rb = Math.hypot(pb.x, pb.y)
  const aa = Math.atan2(pa.y, pa.x)
  let turn = Math.atan2(pb.y, pb.x) - aa
  while (turn > Math.PI) turn -= 2 * Math.PI
  while (turn < -Math.PI) turn += 2 * Math.PI
  const angle = aa + turn * k
  const r = lerp(ra, rb, k)
  const eye = { x: center.x + Math.cos(angle) * r, y: center.y + Math.sin(angle) * r, z: lerp(a.eye.z, b.eye.z, k) }
  return { eye, look, fov }
}
