// Where a clip is filmed. A stage is a centre on the floor; the cast stands
// on a ring around it, facing in.
//
// The map's middle is mirrored across y = 0, with mid lane running north
// along x -166 (world/lineup.ts). `surveyStage` (`modlock dev --no-game --
// survey`) logs the floors there, top surface and the one under it, so a
// stage can be picked from data rather than guessed.
import { Layers, log, trace, type Vector } from 'modlock'

import { floorAt } from '../core/aim'
import { add, forward, scale } from '../core/math'
import { bodyOf, standSpot } from '../core/nav'

export interface Stage {
  /** center is the middle of the ring, on the floor. */
  readonly center: Vector
  /** facing is the yaw the first shot looks along (the side the camera starts). */
  readonly yaw: number
}

export interface Mark {
  readonly at: Vector
  /** yaw faces the ring's centre. */
  readonly yaw: number
}

/**
 * ring stands count marks around stage, radius out, the first at angle start
 * (degrees from the stage's yaw), each on the floor and facing the centre.
 */
export function ring(stage: Stage, count: number, radius: number, start = 180): Mark[] {
  const marks: Mark[] = []
  for (let i = 0; i < count; i++) {
    const yaw = stage.yaw + start + (360 / count) * i
    const out = forward({ pitch: 0, yaw, roll: 0 })
    const spot = add(stage.center, scale(out, radius))
    const at = standSpot(floorAt(spot, 120, 240) ?? spot, bodyOf(), { search: 80, level: stage.center.z, tolerance: 80 })
    marks.push({ at, yaw: yaw + 180 })
  }
  return marks
}

/** floors lists every floor under (x, y) from z top down, highest first. */
export function floors(x: number, y: number, top = 3000, bottom = -500): number[] {
  const out: number[] = []
  let z = top
  for (let i = 0; i < 6 && z > bottom; i++) {
    const hit = trace({ start: { x, y, z }, end: { x, y, z: bottom }, layers: Layers.solid | Layers.playerClip })
    if (!hit || hit.startSolid) {
      z -= 40
      continue
    }
    out.push(Math.round(hit.position.z))
    // Step through the surface (a bridge deck is thin; a building is not).
    let below = hit.position.z - 24
    for (let k = 0; k < 40; k++) {
      const probe = trace({ start: { x, y, z: below }, end: { x, y, z: below - 1 }, layers: Layers.solid | Layers.playerClip })
      if (!probe?.startSolid) break
      below -= 24
    }
    z = below
  }
  return out
}

/** surveyStage logs the floors around the map's middle as a grid (the survey mode). */
export function surveyStage(cx = -166, cy = 0, half = 1400, step = 100): void {
  log('[survey] floors around', cx, cy, `(x across, y down; top/next floor z; '.' none)`)
  log('[survey] x:', Array.from({ length: (half * 2) / step + 1 }, (_, i) => cx - half + i * step).join(' '))
  for (let y = cy + half; y >= cy - half; y -= step) {
    const row: string[] = []
    for (let x = cx - half; x <= cx + half; x += step) {
      const f = floors(x, y)
      row.push(f.length === 0 ? '.' : f.slice(0, 2).join('/'))
    }
    log(`[survey] y ${y}:`, row.join(' '))
  }
  log('[survey] done')
}
