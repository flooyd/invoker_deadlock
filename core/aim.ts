// Crosshair targeting. A third-person camera sits over the shoulder, so a ray
// from the camera along the camera angles passes through the reticle; the
// hero's eye is the fallback for hosts that can't read the camera (bots).
import { ground, Layers, type Pawn, trace, type Vector } from 'modlock'

import { add, forward, scale } from './math'

/** Aim is where the player's crosshair points. */
export interface Aim {
  /** origin is where the ray starts (the camera). */
  readonly origin: Vector
  /** dir is the unit direction of the ray. */
  readonly dir: Vector
  /** point is the first thing the ray hits, or its end at range. */
  readonly point: Vector
  /** entity is the entity hit, 0 for the world or nothing. */
  readonly entity: number
  /** hit is whether the ray hit anything within range. */
  readonly hit: boolean
}

/**
 * aim traces from the player's camera through the crosshair up to range
 * units, passing through the player's own hero and anything in ignore (such
 * as the hero's attached model).
 */
export function aim(pawn: Pawn, range: number, ignore: readonly number[] = []): Aim {
  const origin = pawn.cameraPosition ?? pawn.eyePosition
  const dir = forward(pawn.cameraAngles)
  const end = add(origin, scale(dir, range))
  const found = trace({ start: origin, end, ignore: [pawn.entity, ...ignore] })
  return found
    ? { origin, dir, point: found.position, entity: found.entity, hit: true }
    : { origin, dir, point: end, entity: 0, hit: false }
}

/**
 * bodies are the collision layers of heroes and units. Unit bodies count as
 * solid, so modlock's ground() reads "no floor" when its trace starts inside
 * a mob, and lands on a mob's head when one stands under the point. Floor
 * probes for spells and mob steps pass through them.
 */
const bodies = Layers.npc | Layers.player | Layers.hero | Layers.trooper

/**
 * floorAt is ground() for things that move along the street (rolling
 * meteors, tornadoes, mob steps): the floor under point, searched from
 * `above` over it down to `below` under it, passing through unit bodies. It
 * returns undefined when no floor is in reach or the trace starts inside
 * the world (a wall, a ceiling): that is a real obstacle.
 */
export function floorAt(point: Vector, above = 64, below = 1024): Vector | undefined {
  const hit = trace({
    start: { ...point, z: point.z + above },
    end: { ...point, z: point.z - below },
    layers: Layers.solid | Layers.playerClip,
    exclude: bodies,
  })
  return hit && !hit.startSolid ? hit.position : undefined
}

/**
 * groundAt drops a point to the floor below it (or just above it, when the
 * crosshair hit a wall low down). Used for ground-targeted spells, so aiming
 * at the sky still lands the spell on the street under the crosshair's end,
 * and aiming at an enemy lands it at its feet, not on its head.
 */
export function groundAt(point: Vector): Vector {
  return floorAt(point, 64, 4000) ?? ground(point, { above: 64, below: 4000 }) ?? point
}
