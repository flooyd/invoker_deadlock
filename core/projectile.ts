// Scripted projectiles: a particle the mod flies through the world itself,
// hitting the first enemy or wall in its path. Any hero's attack or skillshot
// (Invoker's orbs, a future Mirana arrow) launches one of these.
//
// Each frame the projectile moves speed*dt and checks that step for an enemy
// body (a capsule around each target's chest, from core/targeting) and for
// the world (one trace). Whichever comes first along the step is hit.
import { after, Layers, trace, type Vector } from 'modlock'

import { addTicker, fx, marker, sound } from './effects'
import { add, scale, segmentDistance3, distance } from './math'
import { enemiesOf, findTarget, type Target } from './targeting'

export interface ProjectileOptions {
  /** team fires it; it hits everyone else. */
  readonly team: number
  readonly from: Vector
  /** dir is a unit direction. */
  readonly dir: Vector
  /** speed is in units per second. */
  readonly speed: number
  /** range is how far it flies before fizzling. */
  readonly range: number
  /** radius widens it against units, so near misses still count. */
  readonly radius: number
  /** fx is the particle that flies; impactFx plays where it lands. */
  readonly fx?: string
  readonly impactFx?: string
  readonly impactSound?: string
  /**
   * steer drives a Dota projectile particle the way Dota does: the particle
   * flies itself toward control point 1 (some use 4) at the speed in point 2.
   * A hidden marker runs just ahead of the projectile and both points follow
   * it. hand, if given, is an entity at the launching hand (Dota's point 9,
   * the launch flash). Its impact is the particle's own end cap, so leave
   * impactFx unset.
   */
  readonly steer?: { readonly hand?: number }
  /** units: false keeps it to the mod's own targets (the AI's shots), not the game's troopers and neutrals. */
  readonly units?: boolean
  /** ignore lists entities it passes through (the shooter and their model). */
  readonly ignore?: readonly number[]
  /** onHit runs once, with the unit hit (or undefined for a wall) and where. */
  onHit?(target: Target | undefined, at: Vector): void
}

/** chest is where a unit is aimed at: about 50 units above its feet. */
const chestHeight = 50

/** launch fires a projectile; it lives on as a ticker until it hits or runs out. */
export function launch(o: ProjectileOptions): void {
  let pos = o.from
  let gone = 0
  // A steered (Dota) particle chases a marker this far ahead of the projectile.
  const lead = 48
  const ahead = (p: Vector) => add(p, scale(o.dir, lead))
  const target = o.steer && o.fx ? marker(ahead(pos)) : undefined
  const targetEntity = target?.entity()
  const anchors = [
    ...(targetEntity !== undefined ? [1, 4].map((index) => ({ index, entity: targetEntity })) : []),
    ...(o.steer?.hand !== undefined ? [{ index: 9, entity: o.steer.hand }] : []),
  ]
  const flying = !o.fx
    ? undefined
    : o.steer
      ? fx(o.fx, pos, undefined, { point: { index: 2, position: { x: o.speed * 1.15, y: 0, z: 0 } }, anchors })
      : fx(o.fx, pos)

  const land = (hit: Target | undefined, at: Vector) => {
    if (target) {
      // Let the particle reach the point, then end it: its end cap is the impact.
      target.move(at)
      after(lead / o.speed + 0.03, () => {
        flying?.remove()
        target.remove()
      })
    } else {
      flying?.remove()
    }
    if (o.impactFx) {
      const boom = fx(o.impactFx, at, 2)
      if (o.impactSound) sound(boom?.entity() ?? hit?.entity, o.impactSound)
    } else if (o.impactSound) {
      sound(hit?.entity, o.impactSound)
    }
    o.onHit?.(hit, at)
  }

  addTicker((_now, dt) => {
    const stepLen = Math.min(o.speed * dt, o.range - gone)
    if (stepLen <= 0) {
      flying?.remove()
      target?.remove()
      return false
    }
    const next = add(pos, scale(o.dir, stepLen))

    // The nearest enemy body along this step.
    let unit: Target | undefined
    let unitT = Infinity
    for (const t of enemiesOf(o.team, o.units !== false)) {
      const chest = { x: t.position.x, y: t.position.y, z: t.position.z + chestHeight }
      const { d, t: along } = segmentDistance3(chest, pos, next)
      if (d <= o.radius && along < unitT) {
        unit = t
        unitT = along
      }
    }

    // The world (or a body the trace found first).
    const hit = trace({ start: pos, end: next, layers: Layers.solid, ignore: o.ignore ?? [] })
    if (hit && !hit.startSolid) {
      const wallT = distance(pos, hit.position) / stepLen
      if (wallT < unitT) {
        land(findTarget(o.team, hit.entity), hit.position)
        return false
      }
    }
    if (unit) {
      land(unit, { ...unit.position, z: unit.position.z + chestHeight })
      return false
    }

    gone += stepLen
    pos = next
    if (target) target.move(ahead(pos))
    else flying?.move(pos)
    return true
  })
}
