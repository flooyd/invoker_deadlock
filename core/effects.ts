// Particles, models and sounds that clean themselves up, plus per-frame
// "tickers" for things that move (projectiles, rolling meteors, walls).
import { resident } from './resident'
import {
  after,
  createModel,
  createParticle,
  emitSound,
  log,
  type Angles,
  type ModelOptions,
  type ParticleOptions,
  type Vector,
  type WorldObject,
} from 'modlock'

/** resources is every particle and model path spells declared, for precache. */
const resources = new Set<string>()

/** declare records resources a spell uses and returns the first, so spells write `const FX = declare('particles/...')`. */
export function declare(path: string): string {
  resources.add(path)
  return path
}

/** declaredResources lists every path declared so far. */
export function declaredResources(): string[] {
  return [...resources]
}

/** FxOptions are ParticleOptions without the required resource and position. */
export type FxOptions = Partial<Omit<ParticleOptions, 'resource' | 'position'>>

/**
 * sized sets the control point a Deadlock effect reads its size from. Most
 * area effects read their radius, in units, from control point 1's x (the
 * game's abilities set it; an effect left without it draws tiny). Some use
 * another point (Seven's storm bolt uses 2) or a second value in y (Priest's
 * cone: x length, y half-width). Check a particle with assets' cpsum notes
 * in NOTES.md before trusting a new one.
 */
export function sized(x: number, cp = 1, y = 0): FxOptions {
  return { point: { index: cp, position: { x, y, z: 0 } } }
}

/**
 * fx starts a particle at position and removes it after seconds (its end cap
 * plays out). Without seconds it stays until the caller removes it.
 */
export function fx(
  resource: string,
  position: Vector,
  seconds?: number,
  options: FxOptions = {},
): WorldObject | undefined {
  const particle = createParticle({ resource, position, ...options })
  if (particle === undefined) {
    warnOnce(`particle ${resource} did not start`)
    return undefined
  }
  if (seconds !== undefined) after(seconds, () => particle.remove())
  return particle
}

/** model places a model and removes it after seconds. */
export function model(
  options: ModelOptions,
  seconds?: number,
): WorldObject | undefined {
  const placed = resident(options.resource) ? createModel(options) : undefined
  if (placed === undefined) {
    warnOnce(`model ${options.resource} did not spawn`)
    return undefined
  }
  if (seconds !== undefined) after(seconds, () => placed.remove())
  return placed
}

/** sound plays a game sound event on an entity, ignoring failure (sounds are cosmetic). */
export function sound(entity: number | undefined, name: string): void {
  if (entity !== undefined && entity !== 0 && name !== '') emitSound(entity, name)
}

/** soundAt plays a sound at a world point by hanging it on a short-lived particle. */
export function soundAt(object: WorldObject | undefined, name: string): void {
  const entity = object?.entity()
  if (entity !== undefined && name !== '') emitSound(entity, name)
}

/**
 * soundAtPoint plays a sound at a world point on a carrier of its own, which
 * goes after seconds. Use it when the effect at that point is about to be
 * removed (a sound stops with the entity it plays on).
 */
export function soundAtPoint(position: Vector, name: string, seconds = 6): void {
  if (name === '') return
  const carrier = marker(position)
  const entity = carrier?.entity()
  if (!carrier || entity === undefined) return
  emitSound(entity, name)
  after(seconds, () => carrier.remove())
}

/** Ticker runs every frame until it returns false. */
export type Ticker = (now: number, dt: number) => boolean

const tickers: Ticker[] = []

/** addTicker runs fn every frame, from the next frame, until it returns false. */
export function addTicker(fn: Ticker): void {
  tickers.push(fn)
}

/** runTickers runs every live ticker once; main.ts calls it each frame. */
export function runTickers(now: number, dt: number): void {
  for (let i = tickers.length - 1; i >= 0; i--) {
    let keep = false
    try {
      keep = tickers[i](now, dt)
    } catch (error) {
      log('ticker failed:', String(error))
    }
    if (!keep) tickers.splice(i, 1)
  }
}

/** clearTickers drops every ticker, as when the world reloads. */
export function clearTickers(): void {
  tickers.length = 0
}

const warned = new Set<string>()

/** warnOnce logs a message the first time only, so a broken effect doesn't flood the log. */
export function warnOnce(message: string): void {
  if (warned.has(message)) return
  warned.add(message)
  log('[invoker]', message)
}

/** level is a level rotation facing yaw degrees. */
export function level(yaw: number): Angles {
  return { pitch: 0, yaw, roll: 0 }
}

/** markerResource backs marker(): any precached particle, never started. */
const markerResource = declare('particles/abilities/unicorn/unicorn_ball_impact.vpcf')

/**
 * marker places an invisible point that other particles' control points can
 * follow (ParticleOptions.anchors) as the mod moves it, or that can ride a
 * model's attachment (parent + SetParentAttachment) to read where it is.
 */
export function marker(position: Vector, options: FxOptions = {}): WorldObject | undefined {
  const m = createParticle({ resource: markerResource, position, ...options, inactive: true })
  if (m === undefined) warnOnce('marker particle did not start')
  return m
}
