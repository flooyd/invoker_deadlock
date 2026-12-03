// Homing projectiles: a Dota tracking particle that chases a unit, the way
// Dota flies a unit-targeted spell (Paralyzing Cask, Death Ward's skulls,
// Spark Wraith). The mod moves a point toward the unit's chest each frame and
// the particle follows it: CP1 and CP4 ride a hidden marker on that point,
// CP2.x is the speed, CP9 the launching hand if given (Dota's launch flash).
// Nothing can block it, as in Dota; if the unit is gone it lands where it
// was last seen.
//
// core/projectile.ts is the straight-line kind (skillshots, attacks that can
// miss); this one always arrives.
import { after, type Vector } from 'modlock'

import { addTicker, fx, marker } from './effects'
import { add, distance, scale, sub } from './math'
import { findTarget } from './targeting'

export interface HomingOptions {
  /** fx is the tracking particle; undefined flies nothing visible (the timing only). */
  readonly fx: string | undefined
  readonly from: Vector
  /** target is the unit chased; team is the side that fired (findTarget sees the target as its enemy). */
  readonly target: number
  readonly team: number
  /** speed is in units per second. */
  readonly speed: number
  /** hand is an entity at the launching hand (CP9). */
  readonly hand?: number
  /** height is where on the unit it lands, above its feet (default 50, the chest). */
  readonly height?: number
  /** arrive runs once, where it landed; alive says whether the unit was still there. */
  arrive(at: Vector, alive: boolean): void
}

/** homing fires one; it lives on as a ticker until it arrives (at most 6 s). */
export function homing(o: HomingOptions): void {
  const up = o.height ?? 50
  const chestOf = (p: Vector): Vector => ({ ...p, z: p.z + up })
  let aim = chestOf(findTarget(o.team, o.target)?.position ?? o.from)
  let pos = o.from
  const point = o.fx ? marker(aim) : undefined
  const pointEntity = point?.entity()
  const anchors = [
    ...(pointEntity !== undefined ? [1, 4].map((index) => ({ index, entity: pointEntity })) : []),
    ...(o.hand !== undefined ? [{ index: 9, entity: o.hand }] : []),
  ]
  const flying = o.fx ? fx(o.fx, o.from, undefined, { point: { index: 2, position: { x: o.speed, y: 0, z: 0 } }, anchors }) : undefined
  let started: number | undefined
  addTicker((now, dt) => {
    started ??= now
    const t = findTarget(o.team, o.target)
    if (t) aim = chestOf(t.position)
    point?.move(aim)
    const gap = distance(pos, aim)
    const step = o.speed * dt
    if (gap > step && now - started < 6) {
      pos = add(pos, scale(sub(aim, pos), step / gap))
      return true
    }
    // Let the particle reach its point, then end it: its end cap is the impact.
    after(0.05, () => {
      flying?.remove()
      point?.remove()
    })
    o.arrive(aim, t !== undefined)
    return false
  })
}
