// Puppet: an animated model prop (a compiled Dota model) that stands on its
// own or rides an entity. It is how anything that isn't the player's hero
// wears a Dota model:
//   - a standing NPC (world/npcs.ts): placed, looping its idle
//   - a summon (Forge Spirit, mobs/ai.ts): parented to a hidden unit's body,
//     switching idle/run as the unit moves and playing its attack and death
// The player's own hero uses core/look.ts, which also handles the camera,
// facing and the hero's speed.
//
// Animation is driven with the prop's inputs (use_animgraph is off on
// createModel props): SetDefaultAnimationLooping is what a one-shot returns
// to, SetAnimationLooping / SetAnimationNotLooping play now.
import { resident } from './resident'
import {
  createModel,
  entityPosition,
  fireInput,
  holdModifierState,
  type Angles,
  type Vector,
  type WorldObject,
} from 'modlock'

import { declare, warnOnce } from './effects'
import { setEntityAlpha } from './look'
import { dotaModels, dotaScale, type DotaModelName } from './models.gen'

export interface PuppetOptions {
  /** model is the compiled model's path (dotaModels.<name>.resource). */
  readonly model: string
  /** scale is the model's size; dotaScale (0.4) for Dota models. */
  readonly scale: number
  /** idle loops while standing; run while moving. */
  readonly idle?: string
  readonly run?: string
  /** attack and death play once. */
  readonly attack?: string
  readonly death?: string
  /** yaw turns the model to face its owner's forward, in degrees. */
  readonly yaw?: number
  /** color tints the model (0xRRGGBBAA). */
  readonly color?: number
}

/**
 * dotaPuppet builds PuppetOptions from the generated catalogue (core/models.gen.ts)
 * and declares the model for precache. Call it at module load (in a const), so
 * the path is declared before onStart precaches.
 *   dotaPuppet('puck')
 *   dotaPuppet('forge_spirit', { scale: 0.5 })
 */
export function dotaPuppet(name: DotaModelName, overrides: Partial<PuppetOptions> = {}): PuppetOptions {
  const m = dotaModels[name] as (typeof dotaModels)[DotaModelName] & Partial<Record<'idle' | 'run' | 'attack' | 'death', string>>
  return {
    model: declare(m.resource),
    scale: dotaScale,
    idle: m.idle,
    run: m.run,
    attack: m.attack,
    death: m.death,
    ...overrides,
  }
}

/** playLoop, playOnce and setDefault are the prop animation inputs, for any model entity. */
export function playLoop(entity: number, sequence: string): void {
  fireInput(entity, 'SetAnimationLooping', { text: sequence })
}

export function playOnce(entity: number, sequence: string): void {
  fireInput(entity, 'SetAnimationNotLooping', { text: sequence })
}

export function setDefaultAnimation(entity: number, sequence: string): void {
  fireInput(entity, 'SetDefaultAnimationLooping', { text: sequence })
  fireInput(entity, 'SetIdleAnimationLooping', { text: sequence })
}

export function setPlaybackRate(entity: number, rate: number): void {
  fireInput(entity, 'SetPlaybackRate', { number: rate })
}

export class Puppet {
  private object?: WorldObject
  private entityId?: number
  private hidden?: number
  private moving = false
  private movedAt = -Infinity
  private busyUntil = 0

  private constructor(readonly options: PuppetOptions) {}

  /** stand places the model at position, facing, looping its idle. */
  static stand(options: PuppetOptions, position: Vector, facing: Angles): Puppet | undefined {
    const p = new Puppet(options)
    return p.spawn(position, facing) ? p : undefined
  }

  /**
   * ride parents the model to entity (a unit's body), and hides the body once
   * the model is up. If the model can't spawn (not mounted, or not precached
   * since the last restart), the body stays visible and this returns undefined.
   */
  static ride(options: PuppetOptions, entity: number): Puppet | undefined {
    const at = entityPosition(entity)
    if (!at) return undefined
    const p = new Puppet(options)
    if (!p.spawn(at.position, { pitch: 0, yaw: at.facing.yaw + (options.yaw ?? 0), roll: 0 })) return undefined
    if (!fireInput(p.entityId!, 'SetParent', { text: '!activator' }, entity)) {
      warnOnce(`SetParent refused for ${options.model}`)
      p.remove()
      return undefined
    }
    p.hidden = entity
    holdModifierState(entity, 'MODIFIER_STATE_DO_NOT_DRAW_MODEL', true)
    setEntityAlpha(entity, 0)
    return p
  }

  /** entity is the model's handle, for traces to ignore. */
  get entity(): number | undefined {
    return this.entityId
  }

  /** move places a standing puppet (not one riding an entity). */
  move(position: Vector, facing: Angles): void {
    this.object?.move(position, facing)
  }

  /**
   * setMoving switches between the idle and run loops. Call it every frame
   * with whether the owner stepped; it holds run for a moment so a unit that
   * skips a step doesn't flicker back to idle.
   */
  setMoving(stepped: boolean, now: number): void {
    if (stepped) this.movedAt = now
    const moving = now - this.movedAt < 0.25
    if (moving === this.moving || this.entityId === undefined) return
    this.moving = moving
    const loop = moving ? (this.options.run ?? this.options.idle) : this.options.idle
    if (!loop) return
    setDefaultAnimation(this.entityId, loop)
    if (now >= this.busyUntil) playLoop(this.entityId, loop)
  }

  /** play runs a one-shot sequence (attack) for about seconds, then returns to idle or run. rate speeds it. */
  play(sequence: string | undefined, seconds: number, now: number, rate?: number): void {
    if (!sequence || this.entityId === undefined) return
    this.busyUntil = now + seconds
    playOnce(this.entityId, sequence)
    if (rate !== undefined) setPlaybackRate(this.entityId, rate)
  }

  /** loop plays a looping sequence (a spin, a stun) until the next play, loop or rest. */
  loop(sequence: string | undefined, seconds: number, now: number): void {
    if (!sequence || this.entityId === undefined) return
    this.busyUntil = now + seconds
    playLoop(this.entityId, sequence)
  }

  /** rest goes back to the idle loop at once (or run, if moving). */
  rest(): void {
    this.busyUntil = 0
    const loop = this.moving ? (this.options.run ?? this.options.idle) : this.options.idle
    if (loop && this.entityId !== undefined) playLoop(this.entityId, loop)
  }

  /** attack and die play the options' sequences. */
  attack(now: number, seconds = 0.6): void {
    this.play(this.options.attack, seconds, now)
  }

  die(now: number): void {
    this.play(this.options.death, 10, now)
  }

  /** remove takes the model away (and shows the body it rode, if that still exists). */
  remove(): void {
    this.object?.remove()
    this.object = undefined
    this.entityId = undefined
    if (this.hidden !== undefined && entityPosition(this.hidden)) {
      holdModifierState(this.hidden, 'MODIFIER_STATE_DO_NOT_DRAW_MODEL', false)
      setEntityAlpha(this.hidden, 255)
    }
    this.hidden = undefined
  }

  private spawn(position: Vector, facing: Angles): boolean {
    const o = this.options
    if (!resident(o.model)) return false
    const object = createModel({ resource: o.model, position, facing, scale: o.scale, color: o.color })
    const entity = object?.entity()
    if (!object || entity === undefined) {
      warnOnce(`model ${o.model} did not spawn: is it mounted (assets/build.ps1) and precached (restart modlock dev)?`)
      object?.remove()
      return false
    }
    this.object = object
    this.entityId = entity
    if (o.idle) {
      setDefaultAnimation(entity, o.idle)
      playLoop(entity, o.idle)
    }
    return true
  }
}
