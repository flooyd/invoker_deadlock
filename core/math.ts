// Small vector helpers on top of modlock's `vector` module (z is up, yaw in
// degrees, positive pitch looks down).
import { type Angles, type Vector, vector } from 'modlock'

export const zero: Vector = { x: 0, y: 0, z: 0 }

/** flat drops a vector's height and normalizes it; a vertical vector becomes +x. */
export function flat(v: Vector): Vector {
  const len = Math.hypot(v.x, v.y)
  return len < 1e-6 ? { x: 1, y: 0, z: 0 } : { x: v.x / len, y: v.y / len, z: 0 }
}

/** yawOf returns the yaw, in degrees, that faces along v. */
export function yawOf(v: Vector): number {
  return (Math.atan2(v.y, v.x) * 180) / Math.PI
}

/** facingYaw is a level rotation that faces yaw. */
export function facingYaw(yaw: number): Angles {
  return { pitch: 0, yaw, roll: 0 }
}

/** rotateFlat turns a level direction by degrees around z. */
export function rotateFlat(v: Vector, degrees: number): Vector {
  const r = (degrees * Math.PI) / 180
  const c = Math.cos(r)
  const s = Math.sin(r)
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c, z: 0 }
}

/** clamp keeps n between lo and hi. */
export function clamp(n: number, lo: number, hi: number): number {
  return Math.min(Math.max(n, lo), hi)
}

/**
 * segmentDistance is the level distance from p to the segment a-b, ignoring
 * height, and how far along the segment (0 to 1) the closest point lies.
 */
export function segmentDistance(p: Vector, a: Vector, b: Vector): { d: number; t: number } {
  const abx = b.x - a.x
  const aby = b.y - a.y
  const len2 = abx * abx + aby * aby
  const t = len2 < 1e-6 ? 0 : clamp(((p.x - a.x) * abx + (p.y - a.y) * aby) / len2, 0, 1)
  const cx = a.x + abx * t
  const cy = a.y + aby * t
  return { d: Math.hypot(p.x - cx, p.y - cy), t }
}

export const { add, sub, scale, distance, flatDistance, forward, lerp } = vector

/** segmentDistance3 is the distance from p to the segment a-b in 3D, and how far along it (0 to 1) the closest point lies. */
export function segmentDistance3(p: Vector, a: Vector, b: Vector): { d: number; t: number } {
  const ab = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }
  const len2 = ab.x * ab.x + ab.y * ab.y + ab.z * ab.z
  const t =
    len2 < 1e-6 ? 0 : clamp(((p.x - a.x) * ab.x + (p.y - a.y) * ab.y + (p.z - a.z) * ab.z) / len2, 0, 1)
  return { d: Math.hypot(p.x - (a.x + ab.x * t), p.y - (a.y + ab.y * t), p.z - (a.z + ab.z * t)), t }
}

/** normalize3 scales v to length 1 (a zero vector becomes +x). */
export function normalize3(v: Vector): Vector {
  const len = Math.hypot(v.x, v.y, v.z)
  return len < 1e-6 ? { x: 1, y: 0, z: 0 } : { x: v.x / len, y: v.y / len, z: v.z / len }
}
