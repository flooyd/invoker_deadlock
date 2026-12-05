// Dota's own particles, imported by scripts/particles.mjs into the mod's local
// addon (NOTES.md, "Dota particles"). dotaFx picks the Dota particle when it
// compiled and a Deadlock stand-in otherwise, and declares it for precache:
//
//   const nova = dotaFx('particles/units/heroes/hero_crystalmaiden/maiden_crystal_nova.vpcf',
//                       'particles/abilities/kelvin/kelvin_frost_grenade_explode.vpcf')
//
// `node scripts/particles.mjs --code` imports every dotaFx path named in the code.
// Dota particles read Dota's control points, not Deadlock's: check what a
// particle reads before using it (the dota-particles skill).
import { after, fireInput, type Vector, type WorldObject } from 'modlock'

import { addTicker, declare, fx, marker } from './effects'
import { compiledParticles } from './particles.gen'

/** dotaFx is path when the Dota particle compiled, else fallback (both are precached if used). */
export function dotaFx(path: string, fallback: string): string {
  return declare(compiledParticles.has(path) ? path : fallback)
}

/**
 * dotaOnly is path when the Dota particle compiled, else undefined: for
 * extras with no Deadlock stand-in (a debuff's frost, an overhead icon).
 * playIf plays one.
 */
export function dotaOnly(path: string): string | undefined {
  return compiledParticles.has(path) ? declare(path) : undefined
}

/** hasDotaFx reports whether a Dota particle compiled (to pick control points to match). */
export function hasDotaFx(path: string): boolean {
  return compiledParticles.has(path)
}

/** PlayOptions set a Dota particle's control points. */
export interface PlayOptions {
  /** points sets control points to fixed values (a radius in x, an end position). */
  readonly points?: Readonly<Record<number, Vector>>
  /** follow ties control points to entities (a target's body, a moving marker). */
  readonly follow?: Readonly<Record<number, number>>
  /** parent makes the particle (control point 0) follow an entity. */
  readonly parent?: number
  /** seconds removes it after a while (its end cap plays); omit to remove it yourself. */
  readonly seconds?: number
}

/** Played is a running particle and the markers carrying its extra control points. */
export interface Played {
  readonly object: WorldObject | undefined
  move(position: Vector): void
  /**
   * set changes a control point after the start, as Dota's code does
   * (Meat Hook's CP4/CP5 switch the chain to retracting). Only points given
   * to play after the first one can change: the first is set once.
   */
  set(index: number, value: Vector): void
  /**
   * remove stops the effect and lets its end cap play out; now = true kills
   * it at once (Dota's DestroyParticle(fx, true)). A soft stop lets particles
   * already flying keep simulating, without the markers that fed their
   * control points: Meat Hook's hook then shot off into the air.
   */
  remove(now?: boolean): void
}

/**
 * play starts a particle with any number of control points. createParticle
 * takes one fixed point; the others ride invisible markers placed at the
 * value itself (an anchor copies an entity's position into the point), so a
 * radius of 300 is a marker at (300, 0, 0). The markers go when it does.
 */
export function play(resource: string, at: Vector, o: PlayOptions = {}): Played {
  const entries = Object.entries(o.points ?? {}).map(([k, v]) => [Number(k), v] as const)
  const [first, ...rest] = entries
  const markers: WorldObject[] = []
  const byIndex = new Map<number, WorldObject>()
  const anchors = Object.entries(o.follow ?? {}).map(([k, entity]) => ({ index: Number(k), entity }))
  for (const [index, value] of rest) {
    const m = marker(value)
    const entity = m?.entity()
    if (m && entity !== undefined) {
      markers.push(m)
      byIndex.set(index, m)
      anchors.push({ index, entity })
    }
  }
  const object = fx(resource, at, undefined, {
    ...(first ? { point: { index: first[0], position: first[1] } } : {}),
    ...(anchors.length ? { anchors } : {}),
    ...(o.parent !== undefined ? { parent: o.parent } : {}),
  })
  let gone = false
  const played: Played = {
    object,
    move: (p) => object?.move(p),
    set: (index, value) => {
      byIndex.get(index)?.move(value)
    },
    remove: (now = false) => {
      if (gone) return
      gone = true
      const entity = now ? object?.entity() : undefined
      if (entity !== undefined) fireInput(entity, 'DestroyImmediately')
      object?.remove()
      for (const m of markers) m.remove()
    },
  }
  if (o.seconds !== undefined) after(o.seconds, () => played.remove())
  return played
}

/** playIf plays a dotaOnly particle, or nothing when it didn't compile. */
export function playIf(resource: string | undefined, at: Vector, o: PlayOptions = {}): Played | undefined {
  return resource === undefined ? undefined : play(resource, at, o)
}

/**
 * Marks keeps one particle riding each marked unit until its time runs out:
 * the look of a debuff (burning, frosted, slowed). Marking again extends it.
 */
export class Marks {
  private readonly on = new Map<number, { fx: Played | undefined; until: number }>()

  /** resource is the particle (undefined: track the units, draw nothing); height lifts it off their feet. */
  constructor(
    private readonly resource: string | undefined,
    private readonly height = 0,
  ) {}

  /**
   * mark shows it on the unit until `until`, and reports whether the unit was
   * unmarked before. The mark ends by itself when its time runs out, even if
   * nothing calls sweep (the caster died, swapped hero, or never sweeps).
   */
  mark(entity: number, position: Vector, until: number): boolean {
    const old = this.on.get(entity)
    if (old) {
      old.until = Math.max(old.until, until)
      return false
    }
    const at = { ...position, z: position.z + this.height }
    const entry = { fx: playIf(this.resource, at, { parent: entity }), until }
    this.on.set(entity, entry)
    addTicker((now) => {
      if (this.on.get(entity) !== entry) return false
      if (now < entry.until) return true
      this.drop(entity)
      return false
    })
    return true
  }

  /** entities lists the marked units. */
  entities(): number[] {
    return [...this.on.keys()]
  }

  get size(): number {
    return this.on.size
  }

  /** drop unmarks one unit (it died). */
  drop(entity: number): void {
    this.on.get(entity)?.fx?.remove()
    this.on.delete(entity)
  }

  /** sweep unmarks the units whose time ran out. */
  sweep(now: number): void {
    for (const [entity, m] of this.on) if (now >= m.until) this.drop(entity)
  }

  clear(): void {
    for (const entity of [...this.on.keys()]) this.drop(entity)
  }
}
