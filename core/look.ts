// A hero's look: hide the stock Deadlock hero and draw a custom model in its
// place, animated from the hero's motion.
//
// Why not swap the hero's model? `SetModel` on the pawn exists, but the pawn is
// driven by Deadlock's animation graph and skeleton; a Dota model has neither,
// so it would T-pose (and the server's hitboxes/anim events expect the stock
// skeleton). Instead:
//   - the pawn is drawn fully transparent (m_nRenderMode 1 + alpha 0, the same
//     fields modlock's Puppet kit writes for ghosts),
//   - createModel places the model as a non-solid prop_dynamic_override with
//     use_animgraph off, so its sequences play with SetAnimation,
//   - the prop is parented to the pawn (SetParent with the pawn as activator),
//     so the client moves it smoothly with the hero; if parenting fails it
//     falls back to moving it every frame.
// Hitboxes stay the stock hero's, which is what the game shoots at anyway.
import { resident } from './resident'
import {
  createModel,
  entityPosition,
  fireInput,
  holdModifierState,
  log,
  type Pawn,
  type Player,
  type WorldObject,
  writeField,
} from 'modlock'

import { clamp } from './math'

/** turnRate is how fast the model turns toward where it runs, in degrees per second. */
const turnRate = 900
/** castTurnRate turns the model back to the aim for a cast or attack. */
const castTurnRate = 2000
/** faceSlack resends the model's facing only after it turns this many degrees. */
const faceSlack = 3
/** movingSpeed is the ground speed, in units/s, above which the hero counts as running. */
const movingSpeed = 45
/**
 * keepEvery is how often, in seconds, the idle or run loop is asserted again
 * outside casts. The engine is trusted to go back to the default loop after a
 * one-shot, but sometimes it doesn't (a sequence the model lacks, a one-shot
 * longer than its slot), and the model then glided frozen until the hero
 * stopped and ran again. SetAnimationNoResetLooping leaves a loop that is
 * already playing alone, so asserting it costs no hitch.
 */
const keepEvery = 0.5

/** wrap180 brings an angle in degrees into [-180, 180). */
function wrap180(degrees: number): number {
  return ((((degrees + 180) % 360) + 360) % 360) - 180
}

export interface LookOptions {
  /** model is the compiled model's game path, e.g. models/heroes/invoker/invoker_full.vmdl. */
  model: string
  /** scale shrinks a Dota-sized model to Deadlock's hero size. */
  scale: number
  /** yaw turns the model to face the hero's forward, in degrees. */
  yaw: number
  /** idle and run are looping sequences. */
  idle: string
  run: string
  /** death plays once when the hero dies. */
  death?: string
  /** runSpeed is the ground speed, in model units/s, the run cycle was authored at. */
  runSpeed: number
}

/** kRenderTransColor draws a model blended by its color's alpha. */
const renderTransColor = 1

/** hideEntity draws an entity fully transparent (or restores it). */
export function setEntityAlpha(entity: number, alpha: number): void {
  writeField(entity, 'CBaseModelEntity', 'm_nRenderMode', 'uint8', alpha >= 255 ? 0 : renderTransColor)
  writeField(entity, 'CBaseModelEntity', 'm_clrRender', 'uint32', 0xffffff | (clamp(alpha, 0, 255) << 24))
}

/** onPawns is each pawn's look, so a spell can hide or tint another hero's model (Hex). */
const onPawns = new Map<number, Look>()

/** lookOnPawn is the Dota model drawn for the hero with this pawn, if any. */
export function lookOnPawn(entity: number): Look | undefined {
  const l = onPawns.get(entity)
  return l && l.attached ? l : undefined
}

export class Look {
  private object?: WorldObject
  private entity?: number
  private pawnEntity?: number
  private parented = false
  private moving = false
  private dead = false
  private castUntil = 0
  /** inCast is true from a cast until the frame that sees it end (and puts idle or run back). */
  private inCast = false
  /** keepAt is when the idle or run loop is next asserted (keepEvery). */
  private keepAt = 0
  private rate = 1
  private alpha = 255
  private hiddenAt = 0
  private checkedAt = 0
  private attachedAt = -10
  private enabled = true
  /**
   * useStateHide holds MODIFIER_STATE_DO_NOT_DRAW_MODEL on the hero, as
   * modlock's parked heroes do. Alpha 0 alone left Seven visible in game, so
   * this is on by default (/look state toggles it).
   */
  useStateHide = true
  /**
   * parent attaches the model to the hero with SetParent (smooth, follows
   * client prediction). If hiding the hero ever hides its children too,
   * /look parent switches to moving the model every frame instead.
   */
  parent = true
  /**
   * faceMove turns the model toward where the hero runs, as Dota heroes do,
   * instead of always along the aim. Strafing and backpedalling then show a
   * forward run the way it was animated, not a sideways slide. Casts and
   * attacks turn him back to the aim. /look face toggles it.
   */
  faceMove = true
  /** relYaw is the model's facing relative to the hero's, in degrees; sentRelYaw is the last one sent. */
  private relYaw = 0
  private sentRelYaw = 0
  private lastFrame = 0
  /**
   * frozenYaw holds the model's facing while the player looks around
   * (lookAround): the model is unparented so the hidden hero can turn with
   * the camera while the model stays put, or faces where it walks.
   */
  private frozenYaw?: number

  constructor(
    readonly player: Player,
    public options: LookOptions,
  ) {}

  /** attached reports whether the model is in the world. */
  get attached(): boolean {
    return this.entity !== undefined
  }

  /** isParented reports whether the model follows the hero by SetParent (else it is moved each frame). */
  get isParented(): boolean {
    return this.parented
  }

  /** modelEntity is the model's entity handle, for traces to ignore. */
  get modelEntity(): number | undefined {
    return this.entity
  }

  /** attach (re)builds the look on the player's current hero. */
  attach(pawn: Pawn, now = 0): void {
    this.detach()
    this.attachedAt = now
    const o = this.options
    // A model this world didn't load would drop the player's game: stay the base hero.
    if (!resident(o.model)) return
    this.hideHero(pawn)
    const object = createModel({
      resource: o.model,
      position: pawn.position,
      facing: { pitch: 0, yaw: this.frozenYaw ?? pawn.eyeAngles.yaw + o.yaw, roll: 0 },
      scale: o.scale,
    })
    if (!object) {
      log('[look] createModel failed for', o.model, '- is the addon mounted and precached?')
      return
    }
    this.object = object
    this.entity = object.entity()
    this.pawnEntity = pawn.entity
    onPawns.set(pawn.entity, this)
    this.dead = false
    this.moving = false
    this.castUntil = 0
    this.inCast = false
    this.keepAt = 0
    this.rate = 1
    this.relYaw = 0
    this.sentRelYaw = 0
    if (this.entity !== undefined) {
      const parent = this.parent && this.frozenYaw === undefined
      this.parented = parent && fireInput(this.entity, 'SetParent', { text: '!activator' }, pawn.entity)
      if (parent && !this.parented) log('[look] SetParent refused; moving the model every frame instead')
      // The default sequence is what a one-shot cast returns to when it ends.
      this.setDefault(o.idle)
      this.loop(o.idle)
    }
    if (this.alpha !== 255 && this.entity !== undefined) setEntityAlpha(this.entity, this.alpha)
  }

  /** detach removes the model and shows the stock hero again. */
  detach(): void {
    this.object?.remove()
    this.object = undefined
    this.entity = undefined
    const pawn = this.player.pawn()
    if (pawn && this.pawnEntity === pawn.entity) {
      setEntityAlpha(pawn.entity, 255)
      if (this.useStateHide) holdModifierState(pawn.entity, 'MODIFIER_STATE_DO_NOT_DRAW_MODEL', false)
    }
    if (this.pawnEntity !== undefined && onPawns.get(this.pawnEntity) === this) onPawns.delete(this.pawnEntity)
    this.pawnEntity = undefined
  }

  /** hideHero draws the stock hero transparent (Deadlock heroes carry their gun in their own model). */
  hideHero(pawn: Pawn): void {
    setEntityAlpha(pawn.entity, 0)
    if (this.useStateHide) holdModifierState(pawn.entity, 'MODIFIER_STATE_DO_NOT_DRAW_MODEL', true)
  }

  /** disable removes the model and shows the stock hero until enable. */
  disable(): void {
    this.enabled = false
    this.detach()
  }

  enable(): void {
    this.enabled = true
  }

  /** frame keeps the model on the hero and picks idle or run from the hero's speed. */
  frame(pawn: Pawn | undefined, now: number): void {
    const step = clamp(now - this.lastFrame, 0, 0.1)
    this.lastFrame = now
    if (!pawn || !this.enabled) return
    // A new pawn (respawn, hero change) or a model the world removed: rebuild,
    // at most every 2 seconds so a model that can't spawn doesn't spam.
    if (now - this.checkedAt > 1) {
      this.checkedAt = now
      if (this.object && this.object.entity() === undefined) this.entity = undefined
    }
    if (pawn.entity !== this.pawnEntity || this.entity === undefined) {
      if (pawn.health > 0 && now - this.attachedAt > 2) this.attach(pawn, now)
      return
    }
    // The game resets render fields on some events; hide again now and then.
    if (now - this.hiddenAt > 4) {
      this.hiddenAt = now
      this.hideHero(pawn)
    }
    if (!this.parented && this.object) {
      if (this.frozenYaw !== undefined && Math.hypot(pawn.velocity.x, pawn.velocity.y) > movingSpeed) {
        // Looking around while walking: face the way he walks, as in Dota.
        this.frozenYaw = (Math.atan2(pawn.velocity.y, pawn.velocity.x) * 180) / Math.PI + this.options.yaw
      }
      const yaw = this.frozenYaw ?? pawn.eyeAngles.yaw + this.options.yaw
      this.object.move(pawn.position, { pitch: 0, yaw, roll: 0 })
    }

    // Death plays once; the respawn re-attaches.
    if (pawn.health <= 0) {
      if (!this.dead && this.options.death) this.once(this.options.death)
      this.dead = true
      return
    }
    this.dead = false

    // Idle or run, by ground speed.
    const speed = Math.hypot(pawn.velocity.x, pawn.velocity.y)
    const moving = speed > movingSpeed
    const casting = now < this.castUntil
    const base = moving ? this.options.run : this.options.idle
    if (moving !== this.moving) {
      this.moving = moving
      this.setDefault(base)
      if (!casting) this.loop(base)
    }
    if (casting) {
      this.inCast = true
    } else {
      if (this.inCast) {
        // The cast's time is up: back to running almost at once (a short
        // grace, so back-to-back attacks don't flash the run between them),
        // or to idle after a moment so a standing cast can finish.
        this.inCast = false
        this.keepAt = now + (moving ? 0.1 : keepEvery)
      }
      if (now >= this.keepAt) {
        this.keepAt = now + keepEvery
        this.keep(base)
      }
    }
    if (this.parented) this.faceRun(pawn, moving && !casting && this.faceMove, casting, step)

    // Scale the run cycle to the hero's speed so feet slide less.
    const wanted = moving && !casting ? clamp(speed / (this.options.runSpeed * this.options.scale), 0.7, 1.9) : 1
    if (Math.abs(wanted - this.rate) > 0.12) this.setRate(wanted)
  }

  /** castEnds is when the current cast's animation time is up (0 or past: none). */
  get castEnds(): number {
    return this.castUntil
  }

  /** lookingAround reports whether the model is held still for the camera. */
  get lookingAround(): boolean {
    return this.frozenYaw !== undefined
  }

  /**
   * lookAround holds the model's facing (on) so the camera can swing around
   * it, or gives the model back to the hero's rotation (off). It rebuilds the
   * model unparented or parented, which restarts its idle.
   */
  lookAround(on: boolean, pawn: Pawn, now: number): void {
    if (on === this.lookingAround || !this.enabled) return
    this.frozenYaw = on ? pawn.eyeAngles.yaw + this.options.yaw : undefined
    this.attach(pawn, now)
  }

  /** play runs a one-shot sequence (a cast) for about seconds, then returns to idle/run. */
  play(sequence: string, seconds: number, now: number, rate = 1.4): void {
    if (this.entity === undefined) return
    this.castUntil = now + seconds
    this.setRate(rate)
    this.once(sequence)
  }

  /**
   * hold loops a sequence for seconds (Blade Fury's spin), through running
   * and stopping, then returns to idle/run. play runs a sequence once, so a
   * short loop given a long time played one cycle and then the run took over.
   */
  hold(sequence: string, seconds: number, now: number): void {
    if (this.entity === undefined) return
    this.castUntil = now + seconds
    this.inCast = true
    this.loop(sequence)
  }

  /** setAlpha draws the model translucent (Ghost Walk) or opaque at 255. */
  setAlpha(alpha: number): void {
    if (alpha === this.alpha) return
    this.alpha = alpha
    if (this.entity !== undefined) setEntityAlpha(this.entity, alpha)
  }

  /**
   * faceRun turns the parented model toward the hero's ground velocity when
   * run is set, else back to the hero's own facing (the aim). The model stays
   * parented, so the client still moves it with its predicted hero. Only the
   * model's yaw relative to the hero changes. MoveObject sets absolute origin
   * and angles, which the engine stores as an offset from the parent. That
   * offset depends on which way the keys push (W, A, S or D), not on the
   * mouse, so turning the camera doesn't make it lag.
   */
  private faceRun(pawn: Pawn, run: boolean, fast: boolean, step: number): void {
    if (!this.object) return
    if (!run && this.relYaw === 0 && this.sentRelYaw === 0) return
    const placed = entityPosition(pawn.entity)
    const heroYaw = placed?.facing.yaw ?? pawn.eyeAngles.yaw
    const want = run ? wrap180((Math.atan2(pawn.velocity.y, pawn.velocity.x) * 180) / Math.PI - heroYaw) : 0
    const turn = wrap180(want - this.relYaw)
    const most = (fast ? castTurnRate : turnRate) * step
    this.relYaw = Math.abs(turn) <= most ? want : wrap180(this.relYaw + Math.sign(turn) * most)
    // Resend after a few degrees of turn, and once more on arriving back at the aim exactly.
    const backToAim = this.relYaw === 0 && this.sentRelYaw !== 0
    if (!backToAim && Math.abs(wrap180(this.relYaw - this.sentRelYaw)) < faceSlack) return
    this.sentRelYaw = this.relYaw
    this.object.move(placed?.position ?? pawn.position, { pitch: 0, yaw: heroYaw + this.relYaw + this.options.yaw, roll: 0 })
  }

  private loop(sequence: string): void {
    if (this.entity === undefined) return
    fireInput(this.entity, 'SetAnimationLooping', { text: sequence })
  }

  /** keep loops sequence unless it is already playing (then it carries on, no restart). */
  private keep(sequence: string): void {
    if (this.entity === undefined) return
    fireInput(this.entity, 'SetAnimationNoResetLooping', { text: sequence })
  }

  private once(sequence: string): void {
    if (this.entity === undefined) return
    fireInput(this.entity, 'SetAnimationNotLooping', { text: sequence })
  }

  private setDefault(sequence: string): void {
    if (this.entity === undefined) return
    fireInput(this.entity, 'SetDefaultAnimationLooping', { text: sequence })
    fireInput(this.entity, 'SetIdleAnimationLooping', { text: sequence })
  }

  private setRate(rate: number): void {
    if (this.entity === undefined) return
    this.rate = rate
    fireInput(this.entity, 'SetPlaybackRate', { number: rate })
  }
}
