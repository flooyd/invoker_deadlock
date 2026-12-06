// The map's three lanes (dl_midtown's trooper lane curves, read by
// scripts/lanes.mjs into lanes.gen.ts): west, mid and east, each four parallel
// slots running from Amber's base (team 2, south) to Sapphire's (team 3,
// north). A Lane is one slot seen from one team's side: arc 0 is its own
// base, `length` the enemy's. bots/match.ts walks AI heroes along them.
import type { Vector } from 'modlock'

import { lanePaths } from './lanes.gen'

export type LaneName = keyof typeof lanePaths
export const laneNames: readonly LaneName[] = ['west', 'mid', 'east']

/** laneByWord reads a lane name as the player says it (left/right as seen from Amber's base). */
export function laneByWord(word: string): LaneName | undefined {
  const w = word.toLowerCase()
  if (['west', 'left', 'top', 'york', 'yellow'].includes(w)) return 'west'
  if (['mid', 'middle', 'center', 'centre'].includes(w)) return 'mid'
  if (['east', 'right', 'bot', 'bottom', 'park', 'green'].includes(w)) return 'east'
  return undefined
}

export interface OnLane {
  /** arc is how far along the lane (from its own base) the nearest point is. */
  readonly arc: number
  /** off is the flat distance from the lane's curve. */
  readonly off: number
}

export class Lane {
  readonly points: readonly Vector[]
  /** arcs[i] is the distance along the lane to points[i]. */
  private readonly arcs: number[] = [0]
  readonly length: number

  constructor(
    readonly name: LaneName,
    readonly slot: number,
    readonly team: number,
  ) {
    const raw = lanePaths[name][slot].map(([x, y, z]) => ({ x, y, z }))
    this.points = team === 3 ? raw.reverse() : raw
    for (let i = 1; i < this.points.length; i++) this.arcs.push(this.arcs[i - 1] + Math.hypot(this.points[i].x - this.points[i - 1].x, this.points[i].y - this.points[i - 1].y))
    this.length = this.arcs[this.arcs.length - 1]
  }

  /** base is where the lane leaves its own base. */
  get base(): Vector {
    return this.points[0]
  }

  /** at is the point at an arc (clamped to the lane), on the curve. */
  at(arc: number): Vector {
    const a = Math.max(0, Math.min(this.length, arc))
    let i = 1
    while (i < this.points.length - 1 && this.arcs[i] < a) i++
    const p = this.points[i - 1]
    const q = this.points[i]
    const span = this.arcs[i] - this.arcs[i - 1]
    const t = span > 0 ? (a - this.arcs[i - 1]) / span : 0
    return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t }
  }

  /**
   * locate finds the nearest point of the lane to a place. Height counts
   * (a lane passing over or under another floor), but less than flat distance.
   */
  locate(v: Vector): OnLane {
    let best = { arc: 0, off: Infinity }
    let bestScore = Infinity
    for (let i = 1; i < this.points.length; i++) {
      const p = this.points[i - 1]
      const q = this.points[i]
      const dx = q.x - p.x
      const dy = q.y - p.y
      const len2 = dx * dx + dy * dy
      const t = len2 > 0 ? Math.max(0, Math.min(1, ((v.x - p.x) * dx + (v.y - p.y) * dy) / len2)) : 0
      const off = Math.hypot(v.x - (p.x + dx * t), v.y - (p.y + dy * t))
      const dz = Math.abs(v.z - (p.z + (q.z - p.z) * t))
      const score = off + Math.max(0, dz - 150) * 2
      if (score < bestScore) {
        bestScore = score
        best = { arc: this.arcs[i - 1] + Math.sqrt(len2) * t, off }
      }
    }
    return best
  }
}
