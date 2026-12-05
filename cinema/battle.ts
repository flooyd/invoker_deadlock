// A staged fight between cinema puppets (the epic clip, cinema/epic.ts).
// Nothing here is a game unit: the heroes are the cast's Dota models, moved,
// turned and animated by the battle, and every blow is choreographed: an
// attack plays the hero's own Dota attack animation and throws its Dota
// projectile (or lands its swing), a spell plays the hero's cast animation,
// its Dota particles and sounds (cinema/moves.ts) and its own voice line.
//
// While `skirmish` is on, every hero not casting, stunned or walking fights
// the enemy across from it on its own: melee heroes close in, ranged heroes
// keep shooting. The clip's beats then call `cast` and `kill` at their cues,
// and move the camera; the battle keeps the scene's marks on the heroes, so
// the shots follow them as they move, fly and fall.
import { createModel, fireInput, log, type Vector, type WorldObject } from 'modlock'

import { dotaAttack } from '../core/attack'
import { HandPoints } from '../core/attack'
import { play, type Played, type PlayOptions } from '../core/dotafx'
import { declare, fx as deadlockFx, marker, sound, soundAtPoint } from '../core/effects'
import { setEntityAlpha } from '../core/look'
import { add, distance, flat, forward, scale, sub, yawOf } from '../core/math'
import { dotaModels, dotaScale, type DotaModelName } from '../core/models.gen'
import { type Puppet, setPlaybackRate } from '../core/puppet'
import { resident } from '../core/resident'
import { floorAt } from '../core/aim'
import { type Body, bodyOf, pathLength, reach, route, standSpot } from '../core/nav'
import { abilityGroup } from '../core/voice'
import { type VoiceLine, voices } from '../core/voice.gen'
import type { Stagehand } from './clip'
import type { Mark } from './stage'

/** Side is a team: a (the left of the first shot, Radiant), b (Dire), or n (neutral: Roshan, everyone's foe). */
export type Side = 'a' | 'b' | 'n'

export interface FighterSpec {
  /** slot is the cast id (a1, a2, b1, b2): the same hero may fight on both sides. */
  readonly slot: string
  readonly hero: string
  readonly name: string
  readonly model: DotaModelName
  readonly side: Side
  /** height is its face above its feet (framing); the chest is about 0.7 of it. */
  readonly height: number
  /** size is how much wider than a hero its body is: heroes stand off this much more (Roshan). */
  readonly size?: number
  /** interval is the seconds between its auto attacks (default about 1.2). */
  readonly interval?: number
  /** boss shrugs off being lifted, thrown and hexed, and stuns hold it at most half a second (Roshan). */
  readonly boss?: boolean
}

/** Move is one spell a hero can cast in a battle (cinema/moves.ts). */
export interface Move {
  /** spell is the hero's spell id, for its voice line. */
  readonly spell: string
  /** anim is the cast sequence; loop holds it (a spin, a channel) for seconds. */
  readonly anim?: string
  readonly loop?: boolean
  /** seconds is how long the hero is busy casting (default 1.1). */
  readonly seconds?: number
  /** close: the hero must stand next to its foe, so it steps in first. */
  readonly close?: boolean
  /** lands is when the blow lands after the cast starts: a finisher's victim falls then. */
  readonly lands: number
  run(a: Act): void
}

/** Act is what a move's code gets: the caster, its foe, and the stage's tools. */
export interface Act {
  readonly me: Fighter
  readonly foe: Fighter
  readonly battle: Battle
  /** later runs fn after seconds (dropped if the take ends first). */
  later(seconds: number, fn: () => void): void
  /** fx plays a particle (undefined plays nothing); one with no seconds goes when the take ends. */
  fx(resource: string | undefined, at: Vector, o?: PlayOptions): Played | undefined
  sound(on: number | undefined, name: string): void
  soundAt(at: Vector, name: string): void
}

/** Fighter is one hero on the battlefield. */
export class Fighter {
  puppet?: Puppet
  /** pos is its feet on the floor; it is drawn at pos + lift + jolt. */
  pos: Vector
  yaw: number
  alive = true
  /** busyUntil: casting or attacking; stunUntil: stunned (both keep it from fighting). */
  busyUntil = 0
  stunUntil = 0
  /** hexUntil: a frog (Lion's Hex) can't cast or attack. */
  hexUntil = 0
  nextAttack = 0
  swings = 0
  /** foe is the enemy it fights (the one across from it, until that one falls). */
  foe?: Fighter
  readonly hands = new HandPoints(['attach_attack1', 'attach_attack2'])
  chestMark?: WorldObject
  /** wantYaw is where it is turning to. */
  wantYaw: number
  /** walk follows path (the corners round what is in the way, then the end) from `from`. */
  walk?: { from: Vector; to: Vector; path: readonly Vector[]; length: number; start: number; seconds: number; then?: () => void }
  /** blockedUntil: its last walk stopped at a wall, so the skirmish doesn't send it again until then. */
  blockedUntil = 0
  /** body is the room it takes (for walls on its walks). */
  readonly body: Body
  lift?: { start: number; seconds: number; height: number; from: Vector; to: Vector }
  jolt?: { start: number; dir: Vector }
  alpha = 255

  constructor(
    readonly spec: FighterSpec,
    at: Mark,
  ) {
    this.pos = at.at
    this.yaw = at.yaw
    this.wantYaw = at.yaw
    const b = bodyOf(spec.height)
    this.body = { radius: b.radius + (spec.size ?? 0) * 0.5, height: b.height }
  }

  get slot(): string {
    return this.spec.slot
  }

  get hero(): string {
    return this.spec.hero
  }

  get side(): Side {
    return this.spec.side
  }

  /** entity is its model (particles parent to it, sounds come from it). */
  get entity(): number | undefined {
    return this.puppet?.entity
  }

  /** chestEntity is a point on its chest that rides the model (what projectiles fly at). */
  get chestEntity(): number | undefined {
    return this.chestMark?.entity() ?? this.entity
  }

  get chestHeight(): number {
    return Math.round(this.spec.height * 0.72)
  }

  /** drawn is where the model stands this frame (lifted while tossed). */
  get drawn(): Vector {
    return { ...this.pos, z: this.pos.z + this.liftNow }
  }

  liftNow = 0

  chest(): Vector {
    const d = this.drawn
    return { ...d, z: d.z + this.chestHeight }
  }

  /** hand is where its attacks and spells leave from: the model's hand, or a little in front of its chest. */
  hand(i = 0): Vector {
    return this.hands.position(i) ?? add(this.chest(), scale(forward({ pitch: 0, yaw: this.yaw, roll: 0 }), 26))
  }

  handEntity(i = 0): number | undefined {
    return this.hands.entity(i)
  }

  /** face turns it toward a point (smoothly, over a few frames). */
  face(at: Vector): void {
    const d = sub(at, this.pos)
    if (Math.hypot(d.x, d.y) > 1) this.wantYaw = yawOf(d)
  }
}

/** AttackLook is how a hero's auto attack looks and sounds in a battle. */
export interface AttackLook {
  readonly melee: boolean
  readonly anims: readonly string[]
  readonly fly?: string
  readonly steer: boolean
  readonly impact?: string
  readonly speed: number
  readonly swing?: string
  readonly hit?: string
}

const meleeHitFx = declare('particles/abilities/melee/melee_impact_heavy.vpcf')

/** Dota's projectile speed: attack specs carry the mod's sped-up pace (x2.9); a film wants to see them fly. */
const filmSpeed = 1 / 2.9

const attackLooks = new Map<string, AttackLook | undefined>()

/** setAttackLook gives a fighter that isn't a hero its attack (Roshan's blows). */
export function setAttackLook(hero: string, look: AttackLook): void {
  attackLooks.set(hero, look)
}

/** attackLook builds a hero's attack look from Dota's data (once; dotaAttack declares the particle at load). */
export function prepareAttack(hero: string, model: DotaModelName): void {
  if (attackLooks.has(hero)) return
  const spec = dotaAttack(hero)
  const m = dotaModels[model] as { attacks?: readonly string[] }
  if (!spec) {
    attackLooks.set(hero, undefined)
    return
  }
  attackLooks.set(hero, {
    melee: spec.melee,
    anims: m.attacks?.length ? m.attacks : spec.anims,
    fly: spec.projectile?.fly,
    steer: spec.projectile?.steer ?? false,
    impact: spec.projectile?.impact,
    speed: Math.max(700, (spec.projectile?.speed ?? 2600) * filmSpeed),
    swing: spec.swingSound,
    hit: spec.hitSound,
  })
}

/** isMelee reports whether a hero fights up close (its Dota attack is melee). */
export function isMelee(hero: string): boolean {
  return attackLooks.get(hero)?.melee ?? false
}

/** sequence finds a model's sequence matching re (its stun, its victory). */
function sequence(model: DotaModelName, re: RegExp): string | undefined {
  return (dotaModels[model] as { sequences: readonly string[] }).sequences.find((s) => re.test(s))
}

/** line picks one of a hero's lines from a group: a short one, at random. */
export function pickLine(lines: readonly VoiceLine[] | undefined, longest = 3.2): VoiceLine | undefined {
  if (!lines?.length) return undefined
  const short = lines.filter((l) => l.seconds <= longest)
  const from = short.length ? short : [...lines].sort((a, b) => a.seconds - b.seconds).slice(0, 1)
  return from[Math.floor(Math.random() * from.length)]
}

const frog = declare('models/props_gameplay/frog.vmdl')

interface Timer {
  readonly at: number
  readonly fn: () => void
}

/**
 * deathSeconds is how long each hero's death animation runs: Dota's frames
 * over its fps, read with `tools/dota-export/bin/dota-export.exe sequences
 * models/heroes/<hero>/<hero>.vmdl` (the catalogue's `death` sequence). A
 * body is frozen just before the end, since a one-shot that ends goes back
 * to the idle loop: a flat 2 s stood Lion (1.1 s) and Crystal Maiden (1.0 s)
 * back up and froze Invoker (3.3 s) halfway down. A hero missing here
 * freezes at 0.75 s.
 */
const deathSeconds: Readonly<Record<string, number>> = {
  abaddon: 2.833,
  alchemist: 3.167,
  ancient_apparition: 0.867,
  antimage: 1.333,
  arc_warden: 3.667,
  axe: 1.3,
  bane: 1.333,
  batrider: 2.0,
  beastmaster: 2.967,
  brewmaster: 3.333,
  bristleback: 1.6,
  crystal_maiden: 1.0,
  earth_spirit: 1.633,
  furion: 1.967,
  invoker: 3.3,
  juggernaut: 0.967,
  legion_commander: 1.3,
  lion: 1.1,
  marci: 2.167,
  meepo: 1.667,
  roshan: 0.767,
  necrolyte: 1.667,
  puck: 1.133,
  pudge: 1.8,
  sniper: 3.667,
  tiny: 3.7,
  witchdoctor: 1.967,
}

/** Mover is something the battle moves each frame until it says it's done (a flying marker). */
type Mover = (now: number, dt: number) => boolean

export class Battle {
  readonly fighters: Fighter[]
  /** skirmish: heroes fight on their own between the clip's casts. */
  skirmish = false
  private hand?: Stagehand
  private now = 0
  private last = 0
  private bound = false
  private timers: Timer[] = []
  private movers: Mover[] = []
  private shown: Played[] = []
  private objects: WorldObject[] = []
  private ended = false
  /** errors counts the battle's code that threw (the headless rehearsal checks it). */
  errors = 0

  constructor(
    specs: readonly FighterSpec[],
    /** marks are the scene's marks: the battle keeps them on the heroes for the shots. */
    private readonly marks: Map<string, Mark>,
  ) {
    for (const s of specs) prepareAttack(s.hero, s.model)
    this.fighters = specs.map((s) => new Fighter(s, marks.get(s.slot) ?? { at: { x: 0, y: 0, z: 0 }, yaw: 0 }))
    for (const f of this.fighters) {
      // Each fights the one across from it (a1 and b1, a2 and b2).
      f.foe = this.fighters.find((o) => o.side !== f.side && o.slot.slice(1) === f.slot.slice(1))
    }
  }

  /** time is the battle's clock (the take's time). */
  get time(): number {
    return this.now
  }

  /** hold keeps f from fighting on its own for seconds (a scripted exchange). */
  hold(f: Fighter, seconds: number): void {
    f.busyUntil = Math.max(f.busyUntil, this.now + seconds)
  }

  /** point is an invisible point to move (a hook's head), removed when the take ends. */
  point(at: Vector): WorldObject | undefined {
    const m = marker(at)
    if (m) this.objects.push(m)
    return m
  }

  /** move runs fn every frame until it returns false. */
  move(fn: (now: number, dt: number) => boolean): void {
    this.movers.push(fn)
  }

  fighter(slot: string): Fighter | undefined {
    return this.fighters.find((f) => f.slot === slot)
  }

  enemiesOf(f: Fighter): Fighter[] {
    return this.fighters.filter((o) => o.side !== f.side && o.alive)
  }

  alliesOf(f: Fighter): Fighter[] {
    return this.fighters.filter((o) => o.side === f.side && o !== f && o.alive)
  }

  /** frame runs every frame of the take (the clip's frame hook). */
  frame(hand: Stagehand): void {
    if (this.ended) return
    this.sync(hand)
    if (!this.bound) this.bind(hand)
    const dt = Math.min(0.1, Math.max(0, this.now - this.last))
    this.last = this.now
    // Timers that come due (a timer may add more).
    const due = this.timers.filter((t) => t.at <= this.now)
    if (due.length) {
      this.timers = this.timers.filter((t) => t.at > this.now)
      for (const t of due.sort((a, b) => a.at - b.at)) this.safely(t.fn)
    }
    this.movers = this.movers.filter((m) => this.safely(() => m(this.now, dt)) === true)
    if (this.skirmish) for (const f of this.fighters) this.fight(f)
    for (const f of this.fighters) this.place(f, dt)
  }

  /** later runs fn after seconds of battle time. */
  later(seconds: number, fn: () => void): void {
    this.timers.push({ at: this.now + Math.max(0, seconds), fn })
  }

  /** fx plays a particle; ones with no seconds are kept to remove at the end. */
  fx(resource: string | undefined, at: Vector, o: PlayOptions = {}): Played | undefined {
    if (!resource || this.ended) return undefined
    const p = play(resource, at, o)
    if (o.seconds === undefined) this.shown.push(p)
    return p
  }

  /** carrier is an invisible point that flies from `from` to where `to` says at speed, then lands. */
  carrier(from: Vector, to: () => Vector, speed: number, land?: (at: Vector) => void): WorldObject | undefined {
    const m = marker(from)
    if (m) this.objects.push(m)
    let at = from
    this.movers.push((_now, dt) => {
      const goal = to()
      const left = distance(at, goal)
      const step = speed * dt
      if (left <= step) {
        at = goal
        m?.move(at)
        land?.(at)
        // The particle following it reaches the point a moment later.
        this.later(0.3, () => m?.remove())
        return false
      }
      at = add(at, scale(sub(goal, at), step / left))
      m?.move(at)
      return true
    })
    return m
  }

  /**
   * bolt flies a Dota tracking particle at f's chest: it steers itself toward
   * control point 1 (and 4, for attack projectiles) at CP2.x's speed, Dota's
   * way. Removing it as it arrives plays its impact.
   */
  bolt(resource: string | undefined, from: Vector, to: Fighter, speed: number, land?: () => void, o: { cp4?: boolean; hand?: number } = {}): void {
    const target = to.chestEntity
    const follow: Record<number, number> = {}
    if (target !== undefined) {
      follow[1] = target
      if (o.cp4) follow[4] = target
    }
    if (o.hand !== undefined) follow[9] = o.hand
    const flying = resource ? play(resource, from, { follow, points: { 2: { x: speed * 1.15, y: 0, z: 0 } } }) : undefined
    if (flying) this.shown.push(flying)
    const travel = distance(from, to.chest()) / speed
    this.later(travel, () => {
      flying?.remove()
      land?.()
    })
  }

  /** walk moves f to `to` at speed (running), then calls then. A boss isn't moved by others' spells (stride moves it). */
  walk(f: Fighter, to: Vector, speed = 340, then?: () => void): number {
    if (f.spec.boss && !this.striding) return 0
    // Round what stands in the way, or up to it (core/nav.ts): never through a wall.
    const path = route(f.pos, to, f.body)
    const end = path[path.length - 1]
    if (Math.hypot(end.x - to.x, end.y - to.y) > 60) f.blockedUntil = this.now + 1.5
    const length = pathLength(f.pos, path)
    // Walled in where it stands: it turns to look, and doesn't run on the spot.
    if (length < 8) {
      f.face(to)
      if (then) this.later(0, () => this.safely(then))
      return 0
    }
    const seconds = Math.max(0.15, length / speed)
    f.walk = { from: f.pos, to: end, path, length, start: this.now, seconds, then }
    f.face(path[0])
    return seconds
  }

  /** stride walks a boss (its own steps; walk refuses a boss, so hooks and kicks don't drag it). */
  stride(f: Fighter, to: Vector, speed = 200, then?: () => void): number {
    this.striding = true
    try {
      return this.walk(f, to, speed, then)
    } finally {
      this.striding = false
    }
  }

  private striding = false

  /** teleport puts f at `to` at once, facing `look` (a boss stays put). */
  teleport(f: Fighter, to: Vector, look?: Vector): void {
    if (f.spec.boss) return
    f.walk = undefined
    // Into the open near `to`, on about the floor it left (not inside a wall or off the bridge).
    // In the room with who it faces (or where it left), not in a nook behind a wall.
    f.pos = standSpot(to, f.body, { search: 160, level: (floorAt(to, 80, 240) ?? f.pos).z, tolerance: 70, within: look ?? f.pos })
    if (look) {
      f.face(look)
      f.yaw = f.wantYaw
    }
  }

  /**
   * hit makes f take a blow from `from`: a jolt away from it, and optionally
   * a stun (its stun animation) or a lift (thrown up and dropped back, or
   * flung to `land`).
   */
  hit(f: Fighter, from?: Vector, o: { stun?: number; lift?: { height: number; seconds: number; land?: Vector } } = {}): void {
    if (!f.alive) return
    const dir = from ? flat(sub(f.pos, from)) : flat(forward({ pitch: 0, yaw: f.yaw + 180, roll: 0 }))
    f.jolt = { start: this.now, dir }
    if (f.spec.boss) {
      if (o.stun) this.stun(f, Math.min(0.5, o.stun))
      return
    }
    if (o.lift) {
      f.walk = undefined
      // Thrown as far as the floor goes that way: short of a wall or the bridge's edge.
      const land = o.lift.land ? reach(f.pos, o.lift.land, f.body) : f.pos
      f.lift = { start: this.now, seconds: o.lift.seconds, height: o.lift.height, from: f.pos, to: land }
    }
    if (o.stun) this.stun(f, o.stun)
  }

  stun(f: Fighter, seconds: number): void {
    if (!f.alive) return
    f.walk = undefined
    f.stunUntil = Math.max(f.stunUntil, this.now + seconds)
    f.busyUntil = Math.max(f.busyUntil, f.stunUntil)
    f.puppet?.loop(sequence(f.spec.model, /stun_anim$|_stun$|^stun$|stun_disabled_anim|^marci_disabled$/), seconds, this.now)
    const until = f.stunUntil
    this.later(seconds, () => {
      if (f.alive && f.stunUntil === until) f.puppet?.rest()
    })
  }

  /**
   * prop places a model on the stage (Death Ward, Tempest Double) facing
   * yaw, tinted if asked; it goes after seconds or when the take ends.
   */
  prop(resource: string, at: Vector, yaw: number, o: { seconds?: number; color?: number; scale?: number } = {}): WorldObject | undefined {
    if (!resident(resource)) {
      log(`[cinema] ${resource} is not loaded (restart modlock dev)`)
      return undefined
    }
    const m = createModel({ resource, position: at, facing: { pitch: 0, yaw, roll: 0 }, scale: dotaScale * (o.scale ?? 1), ...(o.color !== undefined ? { color: o.color } : {}) })
    if (!m) return undefined
    this.objects.push(m)
    if (o.seconds !== undefined) this.later(o.seconds, () => m.remove())
    return m
  }

  /** fade sets f's model see-through (255 solid). */
  fade(f: Fighter, alpha: number): void {
    f.alpha = alpha
    if (f.entity !== undefined) setEntityAlpha(f.entity, alpha)
  }

  /** hex turns f into Lion's frog for seconds. */
  hex(f: Fighter, seconds: number): void {
    if (!f.alive || f.entity === undefined || f.spec.boss) return
    if (!resident(frog)) {
      log('[cinema] the frog model is not loaded (restart modlock dev)')
      return
    }
    const model = createModel({ resource: frog, position: f.drawn, facing: { pitch: 0, yaw: f.yaw, roll: 0 }, scale: dotaScale * 1.6 })
    const e = model?.entity()
    if (!model || e === undefined || !fireInput(e, 'SetParent', { text: '!activator' }, f.entity)) {
      model?.remove()
      return
    }
    this.objects.push(model)
    this.fade(f, 0)
    f.walk = undefined
    f.hexUntil = this.now + seconds
    f.busyUntil = Math.max(f.busyUntil, f.hexUntil)
    this.later(seconds, () => {
      model.remove()
      if (f.alive) this.fade(f, 255)
    })
  }

  /** attack: f's auto attack on t, with its Dota animation, projectile and sounds. */
  attack(f: Fighter, t: Fighter): void {
    const look = attackLooks.get(f.hero)
    if (!look || !f.alive || !t.alive) return
    f.face(t.pos)
    const anim = look.anims[f.swings++ % look.anims.length]
    f.puppet?.play(anim, 0.8, this.now)
    f.busyUntil = this.now + 0.65
    if (look.swing) sound(f.entity, look.swing)
    const windup = 0.3
    if (look.melee) {
      this.later(windup, () => {
        if (!t.alive || !f.alive) return
        deadlockFx(meleeHitFx, t.chest(), 1)
        if (look.hit) sound(t.entity, look.hit)
        this.hit(t, f.pos)
      })
      return
    }
    this.later(windup, () => {
      if (!f.alive) return
      const from = f.hand(f.swings % 2)
      const land = () => {
        if (!t.alive) return
        if (look.hit) sound(t.entity, look.hit)
        this.hit(t, f.pos)
      }
      if (look.steer) this.bolt(look.fly, from, t, look.speed, land, { cp4: true, hand: f.handEntity(f.swings % 2) })
      else if (look.fly) {
        // A Deadlock stand-in doesn't fly itself: it rides a point the battle moves.
        let p: Played | undefined
        const m = this.carrier(from, () => t.chest(), look.speed, (at) => {
          p?.remove()
          if (look.impact) deadlockFx(look.impact, at, 2)
          land()
        })
        const e = m?.entity()
        p = this.fx(look.fly, from, e !== undefined ? { parent: e } : {})
      }
    })
  }

  /**
   * cast: f casts move at t: steps in first if the move is close range, plays
   * the cast animation and the hero's line for that spell, then the move's
   * effects. finisher: t falls when the blow lands. Returns the seconds until
   * it lands.
   */
  cast(f: Fighter, move: Move | undefined, t: Fighter | undefined, finisher = false): number {
    if (!move || !t || !f.alive || !t.alive) return 0
    // A stunned or hexed hero casts as soon as it is free (at most 2 s on).
    let delay = Math.min(2, Math.max(0, f.stunUntil - this.now, f.hexUntil - this.now))
    const reach = 190 + (t.spec.size ?? 0)
    const step = () => {
      if (!move.close || distance(f.pos, t.pos) <= reach) return 0
      return this.walk(f, add(t.pos, scale(flat(sub(f.pos, t.pos)), 130 + (t.spec.size ?? 0))), 520)
    }
    if (delay === 0) delay = step()
    else {
      const free = delay
      this.later(free, () => f.alive && t.alive && step())
      if (move.close && distance(f.pos, t.pos) > reach) delay += distance(f.pos, t.pos) / 520
    }
    f.busyUntil = this.now + delay + (move.seconds ?? 1.1)
    this.later(delay, () => {
      if (!f.alive || !t.alive) return
      f.walk = undefined
      f.stunUntil = 0
      f.face(t.pos)
      f.busyUntil = Math.max(f.busyUntil, this.now + (move.seconds ?? 1.1))
      if (move.anim) {
        if (move.loop) f.puppet?.loop(move.anim, move.seconds ?? 1.1, this.now)
        else f.puppet?.play(move.anim, move.seconds ?? 1.1, this.now)
        if (move.loop) this.later(move.seconds ?? 1.1, () => f.alive && f.puppet?.rest())
      }
      const group = abilityGroup(f.hero, move.spell)
      const line = pickLine(group ? voices[f.hero]?.[group] : undefined, 2.6)
      if (line) this.hand?.voice(line, f.entity)
      const act: Act = {
        me: f,
        foe: t,
        battle: this,
        later: (s, fn) => this.later(s, fn),
        fx: (r, at, o) => this.fx(r, at, o),
        sound: (on, name) => name && sound(on, name),
        soundAt: (at, name) => name && soundAtPoint(at, name),
      }
      this.safely(() => move.run(act))
    })
    if (finisher) this.later(delay + move.lands + 0.12, () => this.kill(t))
    return delay + move.lands
  }

  /** kill: f falls (its death animation), and lies there. */
  kill(f: Fighter): void {
    if (!f.alive) return
    f.alive = false
    f.walk = undefined
    f.busyUntil = Infinity
    if (f.alpha < 255) this.fade(f, 255)
    f.puppet?.die(this.now)
    // A one-shot returns to the idle loop when it ends: freeze the body on its last frames.
    const e = f.entity
    this.later(Math.max(0.3, (deathSeconds[f.hero] ?? 0.85) - 0.1), () => e !== undefined && setPlaybackRate(e, 0))
    for (const o of this.fighters) if (o.foe === f) o.foe = this.enemiesOf(o)[0]
  }

  /** victory: f turns to `look` and plays its victory animation. */
  victory(f: Fighter, look: Vector): void {
    if (!f.alive) return
    f.walk = undefined
    f.busyUntil = Infinity
    f.face(look)
    f.puppet?.play(sequence(f.spec.model, /^victory(_anim)?$/) ?? sequence(f.spec.model, /victory/) ?? (dotaModels[f.spec.model] as { spawn?: string }).spawn, 6, this.now)
  }

  /** end takes away everything the battle made (the take is ending). */
  end(): void {
    this.ended = true
    this.timers = []
    this.movers = []
    for (const p of this.shown) p.remove(true)
    for (const o of this.objects) o.remove()
    for (const f of this.fighters) {
      f.hands.clear()
      f.chestMark?.remove()
    }
    this.shown = []
    this.objects = []
  }

  /** sync takes the take's clock and voice (a cue calls it before acting). */
  sync(hand: Stagehand): void {
    this.hand = hand
    this.now = hand.now
  }

  /** bind finds the cast's models and puts markers on their hands and chests. */
  private bind(hand: Stagehand): void {
    this.bound = true
    this.last = this.now
    for (const f of this.fighters) {
      f.puppet = hand.puppets.get(f.slot)
      const e = f.entity
      if (e === undefined) {
        f.alive = false
        continue
      }
      f.hands.syncHost(e)
      f.chestMark = marker(f.chest(), { parent: e })
    }
    log('[cinema] battle:', this.fighters.map((f) => `${f.slot} ${f.hero}${f.puppet ? '' : ' (no model)'}`).join(', '))
  }

  /** fight is one hero's own fighting while the skirmish runs. */
  private fight(f: Fighter): void {
    if (!f.alive || f.walk || f.lift || this.now < f.busyUntil || this.now < f.stunUntil) return
    if (!f.foe?.alive) f.foe = this.enemiesOf(f)[0]
    const t = f.foe
    if (!t) return
    const look = attackLooks.get(f.hero)
    const d = distance(f.pos, t.pos)
    const size = (t.spec.size ?? 0) + (f.spec.size ?? 0)
    // A walk that stopped at a wall isn't tried again at once: it fights from where it stands.
    const walled = this.now < f.blockedUntil
    if (look?.melee && d > 190 + size && !walled) {
      this.stride(f, add(t.pos, scale(flat(sub(f.pos, t.pos)), 135 + size)), f.spec.boss ? 200 : 340)
      return
    }
    if (look?.melee && d > 320 + size) {
      f.face(t.pos)
      return
    }
    if (!look?.melee && d > 750 && !walled) {
      this.walk(f, add(t.pos, scale(flat(sub(f.pos, t.pos)), 450)))
      return
    }
    if (this.now < f.nextAttack) {
      f.face(t.pos)
      return
    }
    f.nextAttack = this.now + (f.spec.interval ?? 1.0) + Math.random() * 0.45
    this.attack(f, t)
  }

  /** place moves f's model to where it is this frame: walking, flying, jolted, turning. */
  private place(f: Fighter, dt: number): void {
    const p = f.puppet
    if (!p) return
    let stepped = false
    if (f.walk) {
      const w = f.walk
      const k = Math.min(1, (this.now - w.start) / w.seconds)
      // Along the route's legs, turning at each corner.
      let left = k * w.length
      let a = w.from
      for (const p of w.path) {
        const leg = Math.hypot(p.x - a.x, p.y - a.y)
        if (left <= leg || p === w.to) {
          const u = leg > 1e-3 ? Math.min(1, left / leg) : 1
          f.pos = add(a, scale(sub(p, a), u))
          if (u < 1) f.face(p)
          break
        }
        left -= leg
        a = p
      }
      stepped = k < 1
      if (k >= 1) {
        f.walk = undefined
        if (w.then) this.safely(w.then)
      }
    }
    // Walking and flying follow the floor (the bridge arches).
    if (f.walk || f.lift) f.pos = floorAt(f.pos, 60, 160) ?? f.pos
    f.liftNow = 0
    if (f.lift) {
      const l = f.lift
      const k = Math.min(1, (this.now - l.start) / l.seconds)
      f.pos = add(l.from, scale(sub(l.to, l.from), k))
      f.liftNow = Math.sin(Math.PI * k) * l.height
      if (k >= 1) f.lift = undefined
    }
    let draw = f.drawn
    if (f.jolt) {
      const k = (this.now - f.jolt.start) / 0.22
      if (k >= 1) f.jolt = undefined
      else draw = add(draw, scale(f.jolt.dir, Math.sin(Math.PI * k) * 14))
    }
    if (f.alive) p.setMoving(stepped, this.now)
    // Turn toward where it wants to face, 600 degrees a second.
    let turn = f.wantYaw - f.yaw
    while (turn > 180) turn -= 360
    while (turn < -180) turn += 360
    const most = 600 * dt
    f.yaw += Math.abs(turn) <= most ? turn : Math.sign(turn) * most
    p.move(draw, { pitch: 0, yaw: f.yaw, roll: 0 })
    this.marks.set(f.slot, { at: draw, yaw: f.yaw })
  }

  private safely<T>(fn: () => T): T | undefined {
    try {
      return fn()
    } catch (e) {
      this.errors++
      log('[cinema] battle error:', String(e))
      return undefined
    }
  }
}
