// Auto attacks on the fire button, for any hero: a ranged hero throws its
// projectile from its hand (the model's attach_attack1/2), a melee hero swings
// at what's in front of it. Both play the model's own attack animations.
//
//   attack: dotaAttack('furion')           Dota's numbers (heroes/attacks.gen.ts), Deadlock pace
//   attack: dotaAttack('brewmaster', { hitFx: ..., modify: crit })
//
// Pace: Deadlock is a shooter, so attacks come about 4x as often as Dota's
// base attack time and the damage per hit stays Dota's level-1 damage.
// Melee swings hit harder (they're riskier) and reach ~190 units.
import { entityPosition, fireInput, type Player, type Vector, type WorldObject } from 'modlock'

import type { HeroContext } from '../heroes/hero'
import { dotaAttacks } from '../heroes/attacks.gen'
import { hurt } from '../heroes/spell'
import { dotaFx } from './dotafx'
import { dotaSound } from './dotasound'
import { declare, fx, marker, sound } from './effects'
import type { Look } from './look'
import { add, flat, normalize3, rotateFlat, scale, sub } from './math'
import { dotaModels, type DotaModelName } from './models.gen'
import { launch } from './projectile'
import { enemiesOf, findTarget, type Target } from './targeting'

/**
 * ShotExtra changes one ranged throw (Chilling Touch): what flies, and what
 * that throw adds when it hits. Tied to the throw itself, so an earlier
 * plain throw landing first can't take the bonus.
 */
export interface ShotExtra {
  /** fly replaces the projectile particle for this throw (same kind: a steered Dota particle). */
  readonly fly?: string
  /** bonus changes this throw's damage, after modify. */
  bonus?(amount: number, target: Target, ctx: HeroContext): number
  /** hit runs after this throw's damage lands. */
  hit?(target: Target, ctx: HeroContext): void
}

export interface AttackSpec {
  readonly melee: boolean
  /** damage per hit. */
  readonly damage: number
  /** interval is seconds between attacks while fire is held. */
  readonly interval: number
  /** range: how far a projectile flies, or a swing reaches. */
  readonly range: number
  /** windup is seconds from the press to the throw or the hit (Dota's attack point, sped up). */
  readonly windup: number
  /** anims alternate per attack; animRate speeds them to match the windup. */
  readonly anims: readonly string[]
  readonly animRate: number
  /** attachments are the model points projectiles leave from (alternating). */
  readonly attachments: readonly string[]
  /** projectile: what flies, for a ranged hero. steer = a Dota particle (core/projectile.ts). */
  readonly projectile?: { readonly fly: string; readonly impact?: string; readonly steer: boolean; readonly speed: number; readonly radius: number }
  /** arc is a melee swing's half-angle in degrees. */
  readonly arc: number
  readonly swingSound?: string
  readonly hitSound?: string
  readonly hitFx?: string
  /** label names the hits in /dmg and the self-test tally. */
  readonly label: string
  /** modify changes a hit's damage (crits, passives); return the new amount. */
  modify?(amount: number, target: Target, ctx: HeroContext): number
  /** onHit runs after each hit lands (on-hit effects). */
  onHit?(target: Target, ctx: HeroContext): void
  /** shot runs as a ranged attack is thrown, and may change that one throw. */
  shot?(ctx: HeroContext): ShotExtra | undefined
}

/**
 * attackSounds are each hero's own Dota attack sounds (scripts/dotasounds.mjs).
 * swing plays as the attack starts: the whoosh of a melee swing (PreAttack),
 * a ranged hero's cast (Attack). hit plays where it lands: the melee blow
 * (Attack), the projectile's burst (ProjectileImpact). Empty: no Dota sound,
 * and melee keeps the Deadlock swing and hit.
 */
const attackSounds: Readonly<Record<string, { readonly swing: string; readonly hit: string }>> = {
  ancient_apparition: { swing: dotaSound('Hero_Ancient_Apparition.Attack', ''), hit: dotaSound('Hero_Ancient_Apparition.ProjectileImpact', '') },
  brewmaster: { swing: dotaSound('Hero_Brewmaster.PreAttack', ''), hit: dotaSound('Hero_Brewmaster.Attack', '') },
  crystal_maiden: { swing: dotaSound('hero_Crystal.attack', ''), hit: dotaSound('hero_Crystal.projectileImpact', '') },
  earth_spirit: { swing: dotaSound('Hero_EarthSpirit.PreAttack', ''), hit: dotaSound('Hero_EarthSpirit.Attack', '') },
  furion: { swing: dotaSound('Hero_Furion.Attack', ''), hit: dotaSound('Hero_Furion.ProjectileImpact', '') },
  juggernaut: { swing: dotaSound('Hero_Juggernaut.PreAttack', ''), hit: dotaSound('Hero_Juggernaut.Attack', '') },
  legion_commander: { swing: dotaSound('Hero_LegionCommander.PreAttack', ''), hit: dotaSound('Hero_LegionCommander.Attack', '') },
  bristleback: { swing: dotaSound('Hero_Bristleback.PreAttack', ''), hit: dotaSound('Hero_Bristleback.Attack', '') },
  lion: { swing: dotaSound('Hero_Lion.Attack', ''), hit: dotaSound('Hero_Lion.ProjectileImpact', '') },
  lina: { swing: dotaSound('Hero_Lina.attack', ''), hit: dotaSound('Hero_Lina.ProjectileImpact', '') },
  necrolyte: { swing: dotaSound('Hero_Necrolyte.Attack', ''), hit: dotaSound('Hero_Necrolyte.ProjectileImpact', '') },
  axe: { swing: dotaSound('Hero_Axe.PreAttack', ''), hit: dotaSound('Hero_Axe.Attack', '') },
  marci: { swing: dotaSound('Hero_Marci.Attack', ''), hit: dotaSound('Hero_Marci.Attack.Impact', '') },
  witchdoctor: { swing: dotaSound('Hero_WitchDoctor.Attack', ''), hit: dotaSound('Hero_WitchDoctor.ProjectileImpact', '') },
  zuus: { swing: dotaSound('Hero_Zuus.Attack', ''), hit: dotaSound('Hero_Zuus.ProjectileImpact', '') },
  arc_warden: { swing: dotaSound('Hero_ArcWarden.Attack', ''), hit: dotaSound('Hero_ArcWarden.ProjectileImpact', '') },
  abaddon: { swing: dotaSound('Hero_Abaddon.PreAttack', ''), hit: dotaSound('Hero_Abaddon.Attack', '') },
  alchemist: { swing: dotaSound('Hero_Alchemist.PreAttack', ''), hit: dotaSound('Hero_Alchemist.Attack', '') },
  antimage: { swing: dotaSound('Hero_Antimage.PreAttack', ''), hit: dotaSound('Hero_Antimage.Attack', '') },
  bane: { swing: dotaSound('Hero_Bane.Attack', ''), hit: dotaSound('Hero_Bane.ProjectileImpact', '') },
  batrider: { swing: dotaSound('Hero_Batrider.Attack', ''), hit: dotaSound('Hero_Batrider.ProjectileImpact', '') },
  beastmaster: { swing: dotaSound('Hero_Beastmaster.PreAttack', ''), hit: dotaSound('Hero_Beastmaster.Attack', '') },
  blood_seeker: { swing: dotaSound('hero_bloodseeker.PreAttack', ''), hit: dotaSound('hero_bloodseeker.attack', '') },
  bounty_hunter: { swing: dotaSound('Hero_BountyHunter.PreAttack', ''), hit: dotaSound('Hero_BountyHunter.Attack', '') },
  broodmother: { swing: dotaSound('Hero_Broodmother.PreAttack', ''), hit: dotaSound('Hero_Broodmother.Attack', '') },
  centaur: { swing: dotaSound('Hero_Centaur.PreAttack', ''), hit: dotaSound('Hero_Centaur.Attack', '') },
  chaos_knight: { swing: dotaSound('Hero_ChaosKnight.PreAttack', ''), hit: dotaSound('Hero_ChaosKnight.Attack', '') },
  chen: { swing: dotaSound('Hero_Chen.Attack', ''), hit: dotaSound('Hero_Chen.ProjectileImpact', '') },
  meepo: { swing: dotaSound('Hero_Meepo.PreAttack', ''), hit: dotaSound('Hero_Meepo.Attack', '') },
  dark_seer: { swing: dotaSound('Hero_DarkSeer.PreAttack', ''), hit: dotaSound('Hero_DarkSeer.Attack', '') },
  puck: { swing: dotaSound('Hero_Puck.Attack', ''), hit: dotaSound('Hero_Puck.ProjectileImpact', '') },
  rattletrap: { swing: dotaSound('Hero_Rattletrap.PreAttack', ''), hit: dotaSound('Hero_Rattletrap.Attack', '') },
  pudge: { swing: dotaSound('Hero_Pudge.PreAttack', ''), hit: dotaSound('Hero_Pudge.Attack', '') },
  sniper: { swing: dotaSound('Hero_Sniper.attack', ''), hit: dotaSound('Hero_Sniper.ProjectileImpact', '') },
  tiny: { swing: dotaSound('Hero_Tiny.PreAttack', ''), hit: dotaSound('Hero_Tiny.Attack', '') },
  tidehunter: { swing: dotaSound('hero_tidehunter.PreAttack', ''), hit: dotaSound('hero_tidehunter.Attack', '') },
  dark_willow: { swing: dotaSound('Hero_DarkWillow.Attack', ''), hit: dotaSound('Hero_DarkWillow.ProjectileImpact', '') },
  clinkz: { swing: dotaSound('Hero_Clinkz.Attack', ''), hit: dotaSound('Hero_Clinkz.ProjectileImpact', '') },
}

/** pace turns Dota's attack timing into the mod's. */
export const attackPace = {
  /** interval = Dota base attack time x this (Invoker 1.7 s -> 0.42 s). */
  rangedRate: 0.25,
  meleeRate: 0.36,
  /** damage multiplier for melee swings. */
  meleeDamage: 1.5,
  /** projectile speed = Dota's x this (Invoker 900 -> ~2600). */
  speed: 2.9,
  rangedRange: 3500,
  meleeRange: 220,
  /** the longest windup before a throw (a shooter can't wait Dota's 0.5 s). */
  rangedWindup: 0.22,
  meleeWindup: 0.3,
}

const meleeHitFx = declare('particles/abilities/melee/melee_impact_heavy.vpcf')
/** Generic Deadlock stand-in for a ranged hero whose Dota projectile didn't compile. */
const fallbackFly = 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'
const fallbackImpact = declare('particles/abilities/unicorn/unicorn_ball_impact.vpcf')

/**
 * dotaAttack builds a hero's attack from Dota's data (heroes/attacks.gen.ts)
 * and its model's attack sequences (core/models.gen.ts). Undefined if the hero
 * isn't in the data (run scripts/attacks.mjs).
 */
export function dotaAttack(name: string, overrides: Partial<AttackSpec> = {}): AttackSpec | undefined {
  const d = dotaAttacks[name]
  if (!d) return undefined
  const model = dotaModels[name as DotaModelName] as { attacks?: readonly string[] } | undefined
  const anims = model?.attacks?.length ? model.attacks : ['attack']
  const own = attackSounds[name]
  if (d.melee) {
    const windup = Math.min(attackPace.meleeWindup, d.point)
    return {
      melee: true,
      damage: Math.round(d.damage * attackPace.meleeDamage),
      interval: d.rate * attackPace.meleeRate,
      range: attackPace.meleeRange,
      windup,
      anims,
      animRate: d.point / windup,
      attachments: ['attach_attack1', 'attach_attack2'],
      arc: 60,
      swingSound: own?.swing || 'Abrams.Melee.Swing',
      hitSound: own?.hit || 'Damage.Send.Crit',
      hitFx: meleeHitFx,
      label: 'Attack',
      ...overrides,
    }
  }
  const windup = Math.min(attackPace.rangedWindup, d.point)
  const fly = d.projectile ? dotaFx(d.projectile, fallbackFly) : declare(fallbackFly)
  const steer = fly === d.projectile
  return {
    melee: false,
    damage: d.damage,
    interval: d.rate * attackPace.rangedRate,
    range: attackPace.rangedRange,
    windup,
    anims,
    animRate: Math.max(1, d.point / windup),
    attachments: ['attach_attack1', 'attach_attack2'],
    projectile: { fly, impact: steer ? undefined : fallbackImpact, steer, speed: d.projectileSpeed * attackPace.speed, radius: 40 },
    arc: 0,
    ...(own?.swing ? { swingSound: own.swing } : {}),
    ...(own?.hit ? { hitSound: own.hit } : {}),
    label: 'Attack',
    ...overrides,
  }
}

/**
 * HandPoints keeps invisible markers on the model's attachments, so the code
 * can read where the hand (or weapon) is this frame: the model is animated on
 * the client, but a particle parented to an attachment reports its position.
 */
export class HandPoints {
  private markers: (WorldObject | undefined)[] = []
  private host?: number

  constructor(private readonly names: readonly string[]) {}

  /** sync rebuilds the markers when the model changed (respawn, reload, a swapped model). */
  sync(look: Look | undefined): void {
    this.syncHost(look?.modelEntity)
  }

  /** syncHost does the same for any model entity (a cinema puppet). */
  syncHost(host: number | undefined): void {
    if (host === this.host) return
    this.clear()
    this.host = host
    if (host === undefined) return
    const at = entityPosition(host)?.position
    if (!at) return
    for (const name of this.names) {
      const m = marker(at, { parent: host })
      const e = m?.entity()
      if (m && e !== undefined && fireInput(e, 'SetParentAttachment', { text: name })) this.markers.push(m)
      else {
        m?.remove()
        this.markers.push(undefined)
      }
    }
  }

  /**
   * entity of hand i's marker (for a particle's control point to follow). A
   * hand the model lacks (Furion has no attach_attack2: SetParentAttachment
   * succeeds but leaves the marker on the model's origin) gives way to one
   * it has.
   */
  entity(i: number): number | undefined {
    const n = this.markers.length
    for (let k = 0; k < n; k++) {
      const e = this.markers[(i + k) % n]?.entity()
      if (e !== undefined && this.placed(e)) return e
    }
    return undefined
  }

  /** position of hand i, if the model has that attachment (or another hand). */
  position(i: number): Vector | undefined {
    const e = this.entity(i)
    return e === undefined ? undefined : entityPosition(e)?.position
  }

  /** placed: the marker moved off the model's origin, so its attachment exists. */
  private placed(e: number): boolean {
    const p = entityPosition(e)?.position
    const base = this.host !== undefined ? entityPosition(this.host)?.position : undefined
    return p !== undefined && !(base && Math.hypot(p.x - base.x, p.y - base.y, p.z - base.z) < 4)
  }

  clear(): void {
    for (const m of this.markers) m?.remove()
    this.markers = []
    this.host = undefined
  }
}

/** chestPoint is a hero's chest, a little forward and to one side: where an attack leaves without a model. */
function chestPoint(feet: Vector, yaw: number, side: number): Vector {
  const fwd = rotateFlat({ x: 1, y: 0, z: 0 }, yaw)
  const left = rotateFlat(fwd, 90)
  return add(add(feet, scale(fwd, 28)), add(scale(left, 16 * side), { x: 0, y: 0, z: 62 }))
}

/** AutoAttack runs one hero's attack: hold fire to keep attacking. */
export class AutoAttack {
  private held = false
  private next = 0
  private count = 0
  private pending?: { at: number; hand: number }
  private readonly hands: HandPoints
  /** anims, when set, replaces the spec's animations (a hero drawn as another model). */
  anims?: readonly string[]
  /** speed multiplies the attack rate (Take Aim: 1.4 attacks 40% faster). */
  speed = 1

  constructor(
    readonly spec: AttackSpec,
    private readonly player: Player,
    private readonly look: Look | undefined,
  ) {
    this.hands = new HandPoints(spec.attachments)
  }

  /** press and release follow the fire button. */
  press(ctx: HeroContext): void {
    this.held = true
    this.frame(ctx)
  }

  release(): void {
    this.held = false
  }

  /** busy is true while a swing or throw is winding up. */
  get busy(): boolean {
    return this.pending !== undefined
  }

  /** frame starts attacks while fire is held and lands the ones winding up. */
  frame(ctx: HeroContext, blocked = false): void {
    this.hands.sync(this.look)
    if (this.pending && ctx.now >= this.pending.at) {
      const hand = this.pending.hand
      this.pending = undefined
      if (this.spec.melee) this.swing(ctx)
      else this.shoot(ctx, hand)
    }
    if (!this.held || blocked || this.pending || ctx.now < this.next) return
    const s = this.spec
    this.next = ctx.now + s.interval / this.speed
    const anims = this.anims ?? s.anims
    const hand = this.count++ % Math.max(1, anims.length)
    this.pending = { at: ctx.now + s.windup, hand }
    const anim = anims[hand % anims.length]
    if (anim) this.look?.play(anim, Math.max(s.windup + 0.15, Math.min(s.interval, 0.7)), ctx.now, s.animRate)
    if (s.swingSound) sound(ctx.pawn.entity, s.swingSound)
  }

  private shoot(ctx: HeroContext, hand: number): void {
    const s = this.spec
    const p = s.projectile
    if (!p) return
    const pawn = ctx.pawn
    const from = this.hands.position(hand) ?? chestPoint(pawn.position, pawn.eyeAngles.yaw, hand % 2 ? -1 : 1)
    const a = ctx.aim(s.range)
    const toPoint = sub(a.point, from)
    const dir = Math.hypot(toPoint.x, toPoint.y, toPoint.z) > 120 ? normalize3(toPoint) : a.dir
    const model = this.look?.modelEntity
    const player = this.player
    const extra = s.shot?.(ctx)
    // Only a steered Dota particle swaps for another steered one.
    const fly = p.steer && extra?.fly ? extra.fly : p.fly
    launch({
      team: pawn.team,
      from,
      dir,
      speed: p.speed,
      range: s.range,
      radius: p.radius,
      fx: fly,
      impactFx: p.impact,
      impactSound: s.hitSound,
      steer: p.steer ? { hand: this.hands.entity(hand) } : undefined,
      ignore: model !== undefined ? [pawn.entity, model] : [pawn.entity],
      onHit: (target) => {
        if (!target) return
        let amount = s.modify ? s.modify(s.damage, target, ctx) : s.damage
        if (extra?.bonus) amount = extra.bonus(amount, target, ctx)
        hurt(player, target.entity, amount, s.label)
        s.onHit?.(target, ctx)
        extra?.hit?.(target, ctx)
      },
    })
  }

  private swing(ctx: HeroContext): void {
    const s = this.spec
    const pawn = ctx.pawn
    const a = ctx.aim(s.range + 80)
    const facing = flat(a.dir)
    // What the crosshair is on, if close enough; else the nearest enemy in the arc.
    let target: Target | undefined = a.entity ? findTarget(pawn.team, a.entity) : undefined
    if (target && Math.hypot(target.position.x - pawn.position.x, target.position.y - pawn.position.y) > s.range + 40) target = undefined
    if (!target) {
      const cos = Math.cos((s.arc * Math.PI) / 180)
      let best = Infinity
      for (const t of enemiesOf(pawn.team)) {
        const d = sub(t.position, pawn.position)
        const len = Math.hypot(d.x, d.y)
        if (len > s.range + 30 || Math.abs(d.z) > 140) continue
        if (len > 1 && (d.x * facing.x + d.y * facing.y) / len < cos) continue
        if (len < best) {
          best = len
          target = t
        }
      }
    }
    if (!target) return
    const amount = s.modify ? s.modify(s.damage, target, ctx) : s.damage
    hurt(this.player, target.entity, amount, s.label)
    const chest = { ...target.position, z: target.position.z + 50 }
    if (s.hitFx) fx(s.hitFx, chest, 1.5)
    if (s.hitSound) sound(target.entity, s.hitSound)
    s.onHit?.(target, ctx)
  }

  dispose(): void {
    this.hands.clear()
    this.pending = undefined
    this.held = false
  }
}
