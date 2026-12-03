// Stone Remnants: the stones Earth Spirit calls down (Stone Remnant, on V)
// and that the rest of his kit uses: Boulder Smash kicks one far, Geomagnetic
// Grip pulls one back, Rolling Boulder rolls further and faster over one, and
// Magnetize makes one explode. Each is Dota's stonesummon model standing in
// the world, which spells can move along the ground.
import { Layers, trace, type Vector } from 'modlock'

import { dotaSound } from '../../core/dotasound'
import { groundAt } from '../../core/aim'
import { dotaFx, play } from '../../core/dotafx'
import { sound, soundAtPoint } from '../../core/effects'
import { add, facingYaw, flat, scale, sub, yawOf } from '../../core/math'
import { dotaPuppet, Puppet } from '../../core/puppet'
import type { HeroRuntime } from '../simple'

/** lifetime is how long a remnant stands, as in Dota. */
const lifetime = 60
const look = dotaPuppet('stonesummon')
const landFx = dotaFx('particles/units/heroes/hero_earth_spirit/earthspirit_stone_impact.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const breakFx = dotaFx('particles/units/heroes/hero_earth_spirit/espirit_stoneremnant_model_death.vpcf', 'particles/abilities/heavy_barrage_explode.vpcf')

export interface Remnant {
  readonly puppet: Puppet
  at: Vector
  readonly until: number
  /** moving is set while a spell carries it (a smash or a grip), so others leave it be. */
  moving: boolean
}

export function remnantsOf(hero: HeroRuntime): Remnant[] {
  return hero.state<Remnant[]>('remnants', () => [])
}

/** placeRemnant stands a remnant at a floor point; undefined if the model can't spawn. */
export function placeRemnant(hero: HeroRuntime, at: Vector, now: number, yaw: number): Remnant | undefined {
  const puppet = Puppet.stand(look, at, facingYaw(yaw))
  if (!puppet) return undefined
  const r: Remnant = { puppet, at, until: now + lifetime, moving: false }
  remnantsOf(hero).push(r)
  play(landFx, at, { seconds: 2 })
  sound(puppet.entity, dotaSound('Hero_EarthSpirit.StoneRemnant.Impact', 'Ivy.StoneForm.Impact'))
  return r
}

/** breakRemnant crumbles a remnant and forgets it. */
export function breakRemnant(hero: HeroRuntime, r: Remnant): void {
  const list = remnantsOf(hero)
  const i = list.indexOf(r)
  if (i >= 0) list.splice(i, 1)
  play(breakFx, r.at, { points: { 1: r.at }, seconds: 2 })
  // On its own carrier: a sound on the stone would go with it.
  soundAtPoint(r.at, dotaSound('Hero_EarthSpirit.StoneRemnant.Destroy', ''))
  r.puppet.remove()
}

/** nearestRemnant is the standing (not moving) remnant nearest p within radius, on the ground plane. */
export function nearestRemnant(hero: HeroRuntime, p: Vector, radius: number): Remnant | undefined {
  let found: Remnant | undefined
  let best = radius * radius
  for (const r of remnantsOf(hero)) {
    if (r.moving) continue
    const d = (r.at.x - p.x) ** 2 + (r.at.y - p.y) ** 2
    if (d <= best) {
      best = d
      found = r
    }
  }
  return found
}

/**
 * aimedRemnant is the standing remnant the crosshair ray passes nearest
 * (within miss units of its middle), out to range from the caster.
 */
export function aimedRemnant(hero: HeroRuntime, origin: Vector, dir: Vector, from: Vector, range: number, miss: number): Remnant | undefined {
  let found: Remnant | undefined
  let best = miss
  for (const r of remnantsOf(hero)) {
    if (r.moving) continue
    if ((r.at.x - from.x) ** 2 + (r.at.y - from.y) ** 2 > range * range) continue
    const to = sub({ ...r.at, z: r.at.z + 50 }, origin)
    const along = to.x * dir.x + to.y * dir.y + to.z * dir.z
    if (along <= 0) continue
    const off = Math.sqrt(Math.max(0, to.x * to.x + to.y * to.y + to.z * to.z - along * along))
    if (off < best) {
      best = off
      found = r
    }
  }
  return found
}

/**
 * slide moves a remnant up to step units toward goal along the ground. It
 * returns false when a wall stops it.
 */
export function slide(r: Remnant, goal: Vector, step: number): boolean {
  const d = sub(goal, r.at)
  const len = Math.hypot(d.x, d.y)
  if (len < 1e-3) return true
  const dir = flat(d)
  const next = add(r.at, scale(dir, Math.min(step, len)))
  if (blocked(r.at, next)) return false
  r.at = groundAt(next)
  r.puppet.move(r.at, facingYaw(yawOf(dir)))
  return true
}

/** blocked reports whether a wall stands between two ground points (at knee height). */
export function blocked(a: Vector, b: Vector): boolean {
  const hit = trace({ start: { ...a, z: a.z + 40 }, end: { ...b, z: b.z + 40 }, layers: Layers.staticLevel })
  return hit !== undefined && !hit.startSolid
}

/** expireRemnants crumbles the ones whose time is up. */
export function expireRemnants(hero: HeroRuntime, now: number): void {
  for (const r of [...remnantsOf(hero)]) if (now >= r.until && !r.moving) breakRemnant(hero, r)
}

/** clearRemnants removes them all at once (hero change, mod reload). */
export function clearRemnants(hero: HeroRuntime): void {
  for (const r of remnantsOf(hero)) r.puppet.remove()
  remnantsOf(hero).length = 0
}
