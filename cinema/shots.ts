// Shot and layout builders clips share. Each returns a Shot (a pose for how
// long the camera has held it) or the cast's marks.
import type { Vector } from 'modlock'

import { floorAt } from '../core/aim'
import { add, forward, scale, sub } from '../core/math'
import { type CastMember, faceOf, type Shot } from './clip'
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
      const at = floorAt(up(spot, 0), 120, 240) ?? spot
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
