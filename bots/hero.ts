// AI heroes: a bot that plays one of the mod's heroes with its real kit. The
// bot is a Deadlock player (addBot) wearing the hero's Dota model (Look) and
// running the hero's own instance (the same code a human plays), so its
// spells, attacks, particles and voice are the real ones. The brain here
// drives it (Player.drive: where it looks, its movement axes) and presses
// the hero's keys by calling the instance's input directly:
//
//   - pick a foe: the nearest living enemy hero within `hunt`, else an
//     enemy mob unit near it (lane creeps, which can't die, are ignored);
//   - walk: melee heroes close in, ranged ones keep about their range,
//     strafing; with nobody to fight, back to its spot (a `route` instead
//     walks it along a lane and limits whom it fights: bots/match.ts);
//   - attack: Fire held while the foe is in range (the hero's Dota attack);
//   - cast: one of its spells every 1.5-2.5 s while the foe is near, each
//     paced by its own cooldown (even with /cooldowns off), by key
//     (`ai.spells[].press`) or by command (Invoker's combos);
//   - aim: ctx.aim traces from its eyes at the foe's chest, so targeted,
//     ground and skillshot spells all go at the foe.
//
// bots/rematch.ts (live rematches of the cinema battles), bots/enemies.ts
// (/enemies, /allies) and bots/match.ts (/match, the 6v6) make them.
// main.ts runs aiHeroesFrame every frame and passes them their hits
// (aiIncoming, aiOutgoing, aiDamaged).
import { addBot, Buttons, type DamagedEvent, type DamageEvent, log, type Pawn, type Player, trace, type Vector } from 'modlock'

import { type Aim, floorAt } from '../core/aim'
import { Look } from '../core/look'
import { add, flatDistance, normalize3, scale, sub } from '../core/math'
import { enemiesOf, type Target } from '../core/targeting'
import { speak } from '../core/voice'
import type { HeroContext, HeroDefinition, HeroInstance } from '../heroes/hero'
import { aiItems, forgetItems, giveItems } from '../items'
import { unitOf } from '../mobs/ai'

export interface Spot {
  readonly position: Vector
  readonly yaw: number
}

export interface AiHeroOptions {
  readonly def: HeroDefinition
  /** team is 2 (Radiant, the players' side) or 3 (Dire). */
  readonly team: number
  /** spot is where it is put when it spawns (and each respawn), and where it goes back to. */
  readonly spot: Spot
  /** respawns: back at its spot after each death; otherwise it is out (a rematch). */
  readonly respawns: boolean
  /** foes lists who it may fight (default: every enemy hero and enemy mob unit). */
  readonly foes?: () => readonly Target[]
  /** hunt is how far away it goes for a hero (default 2500). */
  readonly hunt?: number
  /** items are Dota items it carries and uses (items/), by id. */
  readonly items?: readonly string[]
  /** route walks it along a lane instead of keeping to its spot (bots/match.ts). */
  readonly route?: Route
}

/** Route is a lane an AI hero keeps to (bots/match.ts): where it walks, whom it may fight, when it runs home. */
export interface Route {
  /** goal is where it walks with no foe: along its lane to the front, or home. */
  goal(pawn: Pawn, t: number): Vector
  /** fights reports whether a foe is in its lane's reach. */
  fights(foe: Target): boolean
  /** fleeing: hurt and running home; it fights nobody. */
  fleeing(pawn: Pawn, t: number): boolean
}

type State = 'joining' | 'alive' | 'dead' | 'out'

const all: AiHero[] = []

/** aiHeroes lists the AI heroes in play. */
export function aiHeroes(): readonly AiHero[] {
  return all
}

export class AiHero {
  state: State = 'joining'
  /** active: the brain fights; off, the hero stands at its spot (a countdown). */
  active = true
  look?: Look
  instance?: HeroInstance
  pawn?: Pawn
  deaths = 0
  private target?: Target
  private retargetAt = 0
  private nextCast = 0
  private nextItem = 0
  private readonly ready = new Map<string, number>()
  private attacking = false
  private release = 0n
  private placeUntil = 0
  private placeNext = 0
  private diedAt = 0
  private lastPos?: Vector
  private stuckFor = 0
  private unstickUntil = 0
  private readonly seed = Math.random() * 10
  private aimAt?: Vector
  /** spot is where it spawns and returns to (a rematch moves it). */
  spot: Spot

  private constructor(
    readonly o: AiHeroOptions,
    readonly player: Player,
  ) {
    this.spot = o.spot
  }

  /** add puts an AI hero in the game (a bot joining); undefined if the game refused a bot. */
  static add(o: AiHeroOptions): AiHero | undefined {
    const player = addBot({ name: o.def.name, team: o.team, hero: o.def.baseHero, position: o.spot.position })
    if (!player) {
      log('[bots] the game refused a bot for', o.def.id)
      return undefined
    }
    const h = new AiHero(o, player)
    all.push(h)
    log('[bots]', o.def.id, 'joins team', o.team, 'slot', player.slot)
    return h
  }

  get def(): HeroDefinition {
    return this.o.def
  }

  get team(): number {
    return this.o.team
  }

  get alive(): boolean {
    return this.state === 'alive'
  }

  /** entity is its hero's entity while it lives. */
  get entity(): number | undefined {
    return this.alive ? this.pawn?.entity : undefined
  }

  /**
   * engage starts a fight: its spells come ready over the next few seconds
   * (its ultimate after 10-16 s), not all at once.
   */
  engage(t: number): void {
    for (const s of this.def.ai?.spells ?? []) this.ready.set(s.id, t + (s.ultimate ? 10 + Math.random() * 6 : 1.5 + Math.random() * 5))
    this.nextCast = t + 1 + Math.random() * 1.5
    this.active = true
  }

  /** describe is one log line: state, health, where, and who it fights. */
  describe(): string {
    const p = this.pawn
    const at = p ? `(${Math.round(p.position.x)}, ${Math.round(p.position.y)}, ${Math.round(p.position.z)})` : '-'
    return `${this.def.id} ${this.state}${this.active ? '' : ' idle'} hp ${p?.health ?? '-'} at ${at} foe ${this.target ? `${this.target.kind} ${this.target.entity}` : 'none'} casts ${this.casts}`
  }

  casts = 0

  /** remove takes it out of the game (the bot leaves). */
  remove(): void {
    if (this.state === 'out') return
    const i = all.indexOf(this)
    if (i >= 0) all.splice(i, 1)
    this.state = 'out'
    try {
      this.instance?.dispose()
    } catch (e) {
      log('[bots] dispose', this.def.id, String(e))
    }
    this.look?.detach()
    forgetItems(this.player)
    this.player.freeze(false)
    this.player.drive()
    this.player.removeBot()
  }

  /** place puts it at its spot now, and again for a few seconds if the game sends it home. */
  place(t: number, spot = this.spot): void {
    this.spot = spot
    this.placeUntil = t + 6
    this.placeNext = t
  }

  context(pawn: Pawn, t: number): HeroContext {
    return { player: this.player, pawn, now: t, aim: (range) => this.aim(pawn, range) }
  }

  /** aim traces from its eyes toward what it aims at (its foe's chest), up to range. */
  private aim(pawn: Pawn, range: number): Aim {
    const origin = pawn.eyePosition
    const to = this.aimAt ?? add(origin, scale(forwardOf(pawn.eyeAngles.yaw, 8), 100))
    const dir = normalize3(sub(to, origin))
    const end = add(origin, scale(dir, range))
    const ignore = [pawn.entity, ...(this.look?.modelEntity !== undefined ? [this.look.modelEntity] : [])]
    const hit = trace({ start: origin, end, ignore })
    return hit ? { origin, dir, point: hit.position, entity: hit.entity, hit: true } : { origin, dir, point: end, entity: 0, hit: false }
  }

  frame(t: number, dt: number): void {
    if (this.state === 'out') return
    const pawn = this.player.pawn()
    this.pawn = pawn
    const living = pawn !== undefined && pawn.health > 0
    // Out of a match for good: it leaves once its body has fallen (before Deadlock respawns it).
    if (this.state === 'dead' && !this.o.respawns && (living || t - this.diedAt > 2.5)) {
      this.remove()
      return
    }
    if (living && this.state !== 'alive') this.spawned(pawn, t)
    else if (!living && this.state === 'alive') this.died(t)
    this.look?.frame(pawn, t)
    if (this.state === 'dead') {
      this.instance?.downed?.(t)
      return
    }
    if (this.state !== 'alive' || !pawn) return
    if (t < this.placeUntil && t >= this.placeNext) {
      this.placeNext = t + 0.5
      if (flatDistance(pawn.position, this.spot.position) > 600) {
        this.player.teleport(this.spot.position, { pitch: 0, yaw: this.spot.yaw, roll: 0 })
      }
    }
    const ctx = this.context(pawn, t)
    if (this.release) {
      this.instance?.input(ctx, 0n, this.release)
      this.release = 0n
    }
    this.instance?.frame(ctx)
    this.think(pawn, ctx, t, dt)
  }

  private spawned(pawn: Pawn, t: number): void {
    const first = this.instance === undefined
    this.state = 'alive'
    if (first) {
      this.look = this.def.look ? new Look(this.player, this.def.look) : undefined
      this.instance = this.def.create(this.player, this.look)
      if (this.o.items?.length) giveItems(this.player, this.def, this.o.items)
    }
    this.place(t)
    this.player.teleport(this.spot.position, { pitch: 0, yaw: this.spot.yaw, roll: 0 })
    this.instance?.spawned(this.context(pawn, t))
    for (const s of this.def.ai?.spells ?? []) this.ready.set(s.id, t + 1 + Math.random() * 4)
    this.nextCast = t + 1.5
    speak(pawn.entity, this.def.id, first ? 'spawn' : 'respawn', 0.6)
  }

  private died(t: number): void {
    this.state = 'dead'
    this.deaths++
    this.diedAt = t
    this.target = undefined
    this.attacking = false
    this.player.drive()
    if (this.pawn) speak(this.pawn.entity, this.def.id, 'death', 0.9, 1)
  }

  /** foes are who it may fight now. */
  private foes(): readonly Target[] {
    if (this.o.foes) return this.o.foes()
    // Without the game's own troopers and neutrals (spell targets, not the AI's fights), and
    // without units that can't die (the mid lane creeps: their kinds are dire_melee etc.,
    // which the old /creep/ test missed, so /match's mid bots fought them forever).
    return enemiesOf(this.team, false).filter((f) => f.kind === 'hero' || !unitOf(f.entity)?.kind.immortal)
  }

  private pick(pawn: Pawn): Target | undefined {
    const hunt = this.o.hunt ?? 2500
    let best: Target | undefined
    let bestScore = Infinity
    for (const f of this.foes()) {
      if (f.entity === pawn.entity || Math.abs(f.position.z - pawn.position.z) > 600) continue
      if (this.o.route && !this.o.route.fights(f)) continue
      const d = flatDistance(f.position, pawn.position)
      // Heroes first; mobs only near.
      const score = f.kind === 'hero' ? d : d + 900
      if ((f.kind === 'hero' ? d > hunt : d > 1100) || score >= bestScore) continue
      best = f
      bestScore = score
    }
    return best
  }

  private think(pawn: Pawn, ctx: HeroContext, t: number, dt: number): void {
    const kit = this.def.ai
    const fleeing = this.o.route?.fleeing(pawn, t) ?? false
    if (fleeing || t >= this.retargetAt || (this.target && !this.foes().some((f) => f.entity === this.target!.entity))) {
      this.retargetAt = t + 0.4
      this.target = this.active && !fleeing ? this.pick(pawn) : undefined
    }
    const fresh = this.target && this.foes().find((f) => f.entity === this.target!.entity)
    this.target = fresh
    const eye = pawn.eyePosition
    const melee = kit?.melee ?? false
    const range = kit?.range ?? 700
    let goal: Vector | undefined
    let yaw = this.spot.yaw
    let pitch = 0
    let forward = 0
    let left = 0
    let pressed = 0n
    if (fresh) {
      const chest = { ...fresh.position, z: fresh.position.z + (fresh.kind === 'hero' ? 48 : 40) }
      this.aimAt = chest
      const to = sub(chest, eye)
      const flat = Math.hypot(to.x, to.y)
      yaw = (Math.atan2(to.y, to.x) * 180) / Math.PI
      pitch = (Math.atan2(-to.z, flat) * 180) / Math.PI
      const keep = melee ? 110 : Math.min(650, Math.max(380, range * 0.75))
      if (flat > keep + 60) forward = 1
      else if (!melee && flat < keep - 220) forward = -0.7
      if (!melee && flat <= keep + 200) left = Math.sin(t * 0.9 + this.seed) * 0.5
      goal = flat > keep + 60 ? fresh.position : undefined
      // Fire while in reach.
      const reach = melee ? 230 : range + 120
      const inReach = flat <= reach
      if (inReach && !this.attacking) {
        this.instance?.input(ctx, Buttons.attack, 0n)
        this.attacking = true
      } else if (!inReach && this.attacking) {
        this.instance?.input(ctx, 0n, Buttons.attack)
        this.attacking = false
      }
      // A spell now and then while the foe is near, and its items.
      if (kit && t >= this.nextCast && flat <= (melee ? 700 : 1100)) this.cast(ctx, t)
      if (this.instance && this.o.items?.length && t >= this.nextItem) {
        this.nextItem = t + 0.7
        aiItems(this.player, this.def, this.instance, ctx, { distance: flat, hero: fresh.kind === 'hero' }, pawn.health / Math.max(1, pawn.maxHealth), melee)
      }
    } else {
      this.aimAt = undefined
      if (this.attacking) {
        this.instance?.input(ctx, 0n, Buttons.attack)
        this.attacking = false
      }
      const home = this.o.route?.goal(pawn, t) ?? this.spot.position
      const d = flatDistance(pawn.position, home)
      if (d > 220) {
        const to = sub(home, pawn.position)
        yaw = (Math.atan2(to.y, to.x) * 180) / Math.PI
        forward = 1
        goal = home
      }
    }
    // Stuck on something while walking: jump and sidestep a moment.
    const moved = this.lastPos ? flatDistance(this.lastPos, pawn.position) : 1
    this.lastPos = pawn.position
    if (goal && forward > 0 && moved < 40 * dt) this.stuckFor += dt
    else this.stuckFor = 0
    if (this.stuckFor > 0.8) {
      this.stuckFor = 0
      this.unstickUntil = t + 0.9
      pressed |= Buttons.jump
    }
    if (t < this.unstickUntil) left = Math.sin(this.seed) > 0 ? 1 : -1
    if (!this.active) {
      forward = 0
      left = 0
    }
    // The edge guard: no step off a ledge (the bridge's sides), unless what
    // it walks to is down there.
    const below = goal ? goal.z < pawn.position.z - 150 : false
    if (!below) {
      if (forward !== 0 && this.ledge(pawn, yaw, Math.sign(forward), 0)) forward = 0
      if (left !== 0 && this.ledge(pawn, yaw, 0, Math.sign(left))) left = 0
    }
    this.player.drive({ facing: { pitch, yaw, roll: 0 }, forward, left, held: 0n, pressed })
  }

  /** ledge: the floor drops away a step along (forward, left) of yaw. */
  private ledge(pawn: Pawn, yaw: number, f: number, l: number): boolean {
    const a = (yaw * Math.PI) / 180
    const dir = { x: Math.cos(a) * f - Math.sin(a) * l, y: Math.sin(a) * f + Math.cos(a) * l, z: 0 }
    const probe = add(pawn.position, scale(dir, 110))
    const floor = floorAt({ ...probe, z: pawn.position.z + 40 }, 0, 140)
    return floor === undefined
  }

  private cast(ctx: HeroContext, t: number): void {
    const ready = (this.def.ai?.spells ?? []).filter((s) => (this.ready.get(s.id) ?? 0) <= t)
    if (!ready.length) return
    const s = ready[Math.floor(Math.random() * ready.length)]
    this.ready.set(s.id, t + Math.max(4, s.cooldown) * (0.8 + Math.random() * 0.5))
    this.nextCast = t + 1.5 + Math.random()
    this.casts++
    if (s.press) {
      this.instance?.input(ctx, s.press, 0n)
      this.release = s.press
    } else if (s.command) this.instance?.command?.(ctx, s.command)
  }
}

const forwardOf = (yaw: number, pitch: number): Vector => {
  const y = (yaw * Math.PI) / 180
  const p = (pitch * Math.PI) / 180
  return { x: Math.cos(p) * Math.cos(y), y: Math.cos(p) * Math.sin(y), z: -Math.sin(p) }
}

/** aiHeroesFrame runs every AI hero; ones that are out of a match are left for their owner to remove. */
export function aiHeroesFrame(t: number, dt: number): void {
  for (const h of [...all]) {
    try {
      h.frame(t, dt)
    } catch (e) {
      log('[bots]', h.def.id, 'frame error:', String(e))
    }
  }
}

function heroOf(entity: number): AiHero | undefined {
  return all.find((h) => h.alive && h.pawn?.entity === entity)
}

/** aiIncoming lets an AI hero's kit change a hit it takes (shields); a new amount or undefined. */
export function aiIncoming(hit: DamageEvent, t: number): number | undefined {
  const h = heroOf(hit.victim)
  return h?.pawn && h.instance?.incoming ? h.instance.incoming(hit, h.context(h.pawn, t)) : undefined
}

/** aiOutgoing lets an AI hero's kit change a hit it deals with its gun. */
export function aiOutgoing(hit: DamageEvent, t: number): number | undefined {
  const h = heroOf(hit.attacker)
  return h?.pawn && h.instance?.outgoing ? h.instance.outgoing(hit, h.context(h.pawn, t)) : undefined
}

export function aiDamaged(hit: DamagedEvent, t: number): void {
  for (const h of all) h.instance?.damaged?.(hit, t)
}

/** isAiHero reports whether a player is one of the AI heroes. */
export function aiHeroOf(player: Player): AiHero | undefined {
  return all.find((h) => h.player.slot === player.slot)
}

/** forgetAiHeroes drops them all (a new world: the bots are gone). */
export function forgetAiHeroes(): void {
  all.length = 0
}
