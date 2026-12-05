// Units the mod drives: hostile mobs, and friendly summons such as Forge
// Spirits. The game spawns a real NPC (so guns hit it, it has health, it gives
// souls and ragdolls); the mod decides where it goes.
//
// Three modes (/ai <mode>), because how far Deadlock's own NPC brain will go
// for a trooper outside its lane is unknown until tried in game:
//   script - the mod walks the unit to its target and deals its hits.
//   native - the mod only spawns it and holds AI_FORCE_AGGRO; the game's AI
//            does everything (expect lane troopers to stand around).
//   hybrid - (default) the mod walks the unit within range, then lets the
//            game's attack happen; if no native hit lands for a while, the
//            mod deals the hit itself. Native hits are counted per kind and
//            reported by /ai.
import {
  after,
  holdModifierState,
  log,
  type Npc,
  type Player,
  spawnNpc,
  trace,
  Layers,
  type Vector,
  writeField,
} from 'modlock'

import { dealDamage } from '../core/hits'
import { floorAt } from '../core/aim'
import { now } from '../core/clock'
import { fx, sized, sound } from '../core/effects'
import { launch } from '../core/projectile'
import { add, clamp, flat, rotateFlat, scale, sub, yawOf } from '../core/math'
import { Puppet, type PuppetOptions } from '../core/puppet'
import { forget, isDisarmed, isStunned, liftHeight, pushVelocity, speedFactor, tauntedBy } from '../core/status'
import { addOwnedBodies, addTargetSource, enemiesOf, findTarget, type Target } from '../core/targeting'

export type AiMode = 'script' | 'native' | 'hybrid'

/** UnitKind is a kind of unit: which NPC the game spawns, and how the mod drives it. */
export interface UnitKind {
  readonly id: string
  readonly className: string
  readonly unit: string
  readonly health: number
  /** speed is the walk speed in units per second. */
  readonly speed: number
  /** range is how close it gets before attacking. */
  readonly range: number
  readonly damage: number
  /** interval is seconds between attacks. */
  readonly interval: number
  /** aggro is how far it looks for a target. */
  readonly aggro: number
  /** tint colors the model (0xRRGGBB), for summons. */
  readonly tint?: number
  /** hitFx plays on the target when the mod deals the unit's hit. */
  readonly hitFx?: string
  /** bodyFx stays on the unit while it lives. */
  readonly bodyFx?: string
  /**
   * look dresses the unit in a model (a Dota summon) that rides its hidden
   * body: idle and run follow its movement, attack plays on each hit, death
   * when it dies. If the model can't spawn, the stock body (with tint) shows.
   */
  readonly look?: PuppetOptions
  /**
   * scripted units always deal their own hits (whatever /ai says), and the
   * stock body is disarmed so its Deadlock gun never fires: a Dota creep
   * swings or throws as Dota's does.
   */
  readonly scripted?: boolean
  /** immortal units are put back to full health every frame (practice targets). */
  readonly immortal?: boolean
  /** windup is the delay from the attack animation to the hit or the throw. */
  readonly windup?: number
  /** projectile is a ranged unit's shot: a steered Dota particle the mod flies. */
  readonly projectile?: { readonly fly: string; readonly speed: number; readonly impactSound?: string }
  /** swingSound plays as it attacks; hitSound where a melee hit lands. */
  readonly swingSound?: string
  readonly hitSound?: string
  /** fightsUnits goes for enemy units before heroes (lane creeps fight each other). */
  readonly fightsUnits?: boolean
  /** chest is the height its shots leave from and land on. */
  readonly chest?: number
  /** onHit runs after each hit the mod deals for the unit (Beastmaster's boar poisons, a hawk roots). */
  readonly onHit?: (target: Target, unit: Unit) => void
  /**
   * followsOwner: with no enemy in reach, a summon walks back to within this
   * distance of its owner instead of standing where the fight ended (Meepo's
   * clones).
   */
  readonly followsOwner?: number
  /**
   * controllable units are copies of the hero (Meepo's clones, Tempest
   * Double, phantasms): Tab swaps the player into one (core/control.ts).
   */
  readonly controllable?: boolean
  /**
   * leash keeps a unit near where it spawned, as Dota's neutral camps and
   * Roshan stay in theirs: it only fights enemies within this distance of its
   * home, and walks back when there are none.
   */
  readonly leash?: number
}

/** Unit is one live unit. */
export interface Unit {
  readonly npc: Npc
  readonly kind: UnitKind
  readonly team: number
  /** owner is the player a summon fights for; its hits count as theirs. */
  readonly owner?: Player
  /** expires is when a summon vanishes; Infinity for mobs. */
  readonly expires: number
  position: Vector
  yaw: number
  nextAttack: number
  inRangeSince: number
  lastNativeHit: number
  diedAt: number
  /** stuckFor counts seconds spent unable to step, to give up on a target. */
  stuckFor: number
  /** puppet is the kind's look on this unit, when it spawned. */
  puppet?: Puppet
  /** hits counts the hits it has landed (a melee blow, or a shot that reached someone). */
  hits: number
  /** home is where it spawned (a leashed unit returns there). */
  readonly home: Vector
}

const units = new Map<number, Unit>()
const nativeHits = new Map<string, number>()
let mode: AiMode = 'hybrid'

addTargetSource(() => {
  const out: Target[] = []
  for (const u of units.values()) {
    if (u.diedAt === 0) out.push({ entity: u.npc.entity, position: u.position, team: u.team, kind: 'mob' })
  }
  return out
})

// Every body the mod drives, dying ones too: the game-unit lookup must never read them.
addOwnedBodies(() => units.keys())

export function setAiMode(m: AiMode): void {
  mode = m
}

export function aiMode(): AiMode {
  return mode
}

/** aiReport describes how units have been fighting, for /ai. */
export function aiReport(): string {
  const hits = [...nativeHits].map(([k, n]) => `${k}:${n}`).join(' ') || 'none'
  return `ai=${mode}, units=${units.size}, native hits by kind: ${hits}`
}

/** allUnits lists every live unit. */
export function allUnits(): Unit[] {
  return [...units.values()].filter((u) => u.diedAt === 0)
}

/** unitOf returns the unit for an entity, if the mod drives it. */
export function unitOf(entity: number): Unit | undefined {
  return units.get(entity)
}

/** spawnUnit spawns a unit of kind for team at position. */
export function spawnUnit(
  kind: UnitKind,
  team: number,
  position: Vector,
  options: { owner?: Player; seconds?: number; yaw?: number } = {},
): Unit | undefined {
  const yaw = options.yaw ?? 0
  const npc = spawnNpc({
    className: kind.className,
    unit: kind.unit,
    team,
    position,
    facing: { pitch: 0, yaw, roll: 0 },
    health: kind.health,
    maxHealth: kind.health,
  })
  if (!npc) {
    log('[ai] spawnNpc refused', kind.className, kind.unit)
    return undefined
  }
  const u: Unit = {
    npc,
    kind,
    team,
    owner: options.owner,
    expires: options.seconds !== undefined ? now() + options.seconds : Infinity,
    position,
    yaw,
    nextAttack: now() + 1,
    inRangeSince: 0,
    lastNativeHit: 0,
    diedAt: 0,
    stuckFor: 0,
    hits: 0,
    home: position,
  }
  units.set(npc.entity, u)
  // A scripted unit's body never fights: disarmed, and not pushed to aggro.
  if (kind.scripted) holdModifierState(npc.entity, 'MODIFIER_STATE_DISARMED', true)
  else holdModifierState(npc.entity, 'MODIFIER_STATE_AI_FORCE_AGGRO', true)
  if (kind.bodyFx) fx(kind.bodyFx, position, options.seconds, { parent: npc.entity })
  if (kind.look) u.puppet = Puppet.ride(kind.look, npc.entity)
  if (kind.tint !== undefined && !u.puppet) {
    writeField(npc.entity, 'CBaseModelEntity', 'm_clrRender', 'uint32', (kind.tint & 0xffffff) | (255 << 24))
  }
  return u
}

/** removeUnit takes a unit out of the world now. */
export function removeUnit(u: Unit): void {
  targetOf.delete(u.npc.entity)
  u.puppet?.remove()
  u.npc.remove()
  units.delete(u.npc.entity)
  forget(u.npc.entity)
}

/** removeAll removes every unit, as /mobs 0 or a world reload does. */
export function removeAll(filter: (u: Unit) => boolean = () => true): void {
  for (const u of [...units.values()]) if (filter(u)) removeUnit(u)
}

/** forgetAllUnits drops the registry without touching entities (the world already went away). */
export function forgetAllUnits(): void {
  units.clear()
  targetOf.clear()
}

/** noteHit records a hit the game applied, so hybrid mode knows native attacks work. */
export function noteHit(attacker: number): void {
  const u = units.get(attacker)
  if (!u) return
  u.lastNativeHit = now()
  nativeHits.set(u.kind.id, (nativeHits.get(u.kind.id) ?? 0) + 1)
  u.puppet?.attack(now(), u.kind.interval * 0.8)
}

/** noteDeath marks a unit dead; its body stays a few seconds, then goes. */
export function noteDeath(entity: number): void {
  const u = units.get(entity)
  if (u && u.diedAt === 0) {
    u.diedAt = now()
    u.puppet?.die(u.diedAt)
  }
}

/** blocked reports whether a wall stands between a and b at knee height. */
function blocked(a: Vector, b: Vector, self: number): boolean {
  const hit = trace({
    start: { ...a, z: a.z + 36 },
    end: { ...b, z: b.z + 36 },
    layers: Layers.staticLevel,
    ignore: [self],
  })
  return hit !== undefined && !hit.startSolid
}

/**
 * step walks u up to distance toward dir, sliding around corners: it tries
 * straight ahead, then 40 and 80 degrees to either side.
 */
function step(u: Unit, dir: Vector, distance: number): boolean {
  for (const turn of [0, 40, -40, 80, -80]) {
    const d = turn === 0 ? dir : rotateFlat(dir, turn)
    const next = add(u.position, scale(d, distance))
    if (blocked(u.position, next, u.npc.entity)) continue
    // Through other bodies: a mob pressed against another, or against the hero, isn't stuck.
    const f = floorAt(next, 40, 120)
    if (!f) continue
    if (f.z - u.position.z > 34) continue // a ledge too tall to step up
    u.position = f
    return true
  }
  return false
}

/** targetOf is each unit's current target, so a lane creep can spread out over its enemies. */
const targetOf = new Map<number, number>()

function pickTarget(u: Unit): Target | undefined {
  // A taunted unit (Duel) goes for its taunter while that one lives.
  const forced = tauntedBy(u.npc.entity)
  const taunter = forced !== undefined ? findTarget(u.team, forced) : undefined
  if (taunter) {
    targetOf.set(u.npc.entity, taunter.entity)
    return taunter
  }
  const enemies = enemiesOf(u.team, false).filter((t) => t.entity !== u.npc.entity)
  // Lane creeps fight the other side's units first, heroes only when none are near.
  const pool = u.kind.fightsUnits && enemies.some((t) => t.kind === 'mob' && near(u, t, u.kind.aggro)) ? enemies.filter((t) => t.kind === 'mob') : enemies
  let best: Target | undefined
  let bestScore = Infinity
  for (const t of pool) {
    const d = Math.hypot(t.position.x - u.position.x, t.position.y - u.position.y)
    if (d >= u.kind.aggro || Math.abs(t.position.z - u.position.z) >= 400) continue
    if (u.kind.leash !== undefined && Math.hypot(t.position.x - u.home.x, t.position.y - u.home.y) > u.kind.leash) continue
    // Each ally already on this target counts as 80 units further, so attackers spread.
    let crowd = 0
    if (u.kind.fightsUnits) for (const [who, on] of targetOf) if (on === t.entity && who !== u.npc.entity) crowd++
    const score = d + crowd * 80
    if (score < bestScore) {
      best = t
      bestScore = score
    }
  }
  if (best) targetOf.set(u.npc.entity, best.entity)
  else targetOf.delete(u.npc.entity)
  return best
}

function near(u: Unit, t: Target, range: number): boolean {
  return Math.hypot(t.position.x - u.position.x, t.position.y - u.position.y) < range && Math.abs(t.position.z - u.position.z) < 400
}

/**
 * hit deals the unit's attack to target, credited to its owner for summons.
 * With a windup the animation starts now and the hit (or the throw) lands
 * after it; a projectile flies to the target and deals the hit where it lands.
 */
function hit(u: Unit, target: Target): void {
  const k = u.kind
  u.puppet?.attack(now(), k.interval * 0.8)
  sound(u.puppet?.entity ?? u.npc.entity, k.swingSound ?? '')
  const land = () => {
    if (!units.has(u.npc.entity) || u.diedAt !== 0) return
    const attacker = u.owner?.pawn()?.entity ?? u.npc.entity
    if (k.projectile) {
      const chest = k.chest ?? 50
      const from = { x: u.position.x, y: u.position.y, z: u.position.z + chest }
      const aim = { x: target.position.x, y: target.position.y, z: target.position.z + 50 }
      const to = sub(aim, from)
      const len = Math.hypot(to.x, to.y, to.z) || 1
      launch({
        team: u.team,
        units: false,
        from,
        dir: scale(to, 1 / len),
        speed: k.projectile.speed,
        range: k.range * 1.6,
        radius: 30,
        fx: k.projectile.fly,
        steer: {},
        impactSound: k.projectile.impactSound,
        ignore: u.puppet?.entity !== undefined ? [u.npc.entity, u.puppet.entity] : [u.npc.entity],
        onHit: (t) => {
          if (!t) return
          dealDamage({ victim: t.entity, attacker, amount: k.damage, kind: 'attack' })
          u.hits++
          k.onHit?.(t, u)
        },
      })
      return
    }
    dealDamage({ victim: target.entity, attacker, amount: k.damage, kind: 'attack' })
    u.hits++
    k.onHit?.(target, u)
    sound(target.entity, k.hitSound ?? '')
    if (k.hitFx) fx(k.hitFx, { ...target.position, z: target.position.z + 50 }, 1.5, sized(45))
  }
  if (k.windup) after(k.windup, land)
  else land()
}

/** runUnits drives every unit one frame. Keep it cheap: a few traces per unit. */
export function runUnits(dt: number): void {
  const t = now()
  for (const u of [...units.values()]) {
    const state = u.npc.read()
    // A practice target heals every hit at once (a hit bigger than its whole health still kills it).
    if (u.kind.immortal && state && state.health > 0 && state.health < u.kind.health) u.npc.setHealth(u.kind.health, u.kind.health)
    if (u.diedAt === 0 && (!state || state.health <= 0)) {
      u.diedAt = t
      u.puppet?.die(t)
    }
    if (u.diedAt !== 0) {
      // Leave the body to fall, then clear it.
      if (t - u.diedAt > 4 || !state) removeUnit(u)
      continue
    }
    if (t >= u.expires) {
      removeUnit(u)
      continue
    }
    if (state) {
      // The game may have moved it (native AI, knockback): follow the game.
      if (mode === 'native' || Math.hypot(state.position.x - u.position.x, state.position.y - u.position.y) > 4) {
        u.position = state.position
      }
    }
    if (mode === 'native') continue

    const lifted = liftHeight(u.npc.entity)
    const pushed = pushVelocity(u.npc.entity)
    const stunned = isStunned(u.npc.entity)
    let moved = false

    if (pushed) {
      const len = Math.hypot(pushed.x, pushed.y)
      if (len > 1) moved = step(u, flat(pushed), len * dt) || moved
    } else if (!stunned) {
      const target = pickTarget(u)
      if (target) {
        const to = sub(target.position, u.position)
        const dist = Math.hypot(to.x, to.y)
        u.yaw = yawOf(to)
        if (dist > u.kind.range * 0.85) {
          u.inRangeSince = 0
          const stepLen = Math.min(u.kind.speed * speedFactor(u.npc.entity) * dt, dist - u.kind.range * 0.7)
          if (stepLen > 0) {
            if (step(u, flat(to), stepLen)) {
              moved = true
              u.stuckFor = 0
            } else {
              u.stuckFor += dt
            }
          }
        } else {
          if (u.inRangeSince === 0) u.inRangeSince = t
          // Hybrid: give the game's attack a chance, then strike for it.
          const nativeRecently = t - u.lastNativeHit < 3
          const waited = t - u.inRangeSince > 1.2
          if (t >= u.nextAttack && !isDisarmed(u.npc.entity) && (mode === 'script' || u.kind.scripted || (!nativeRecently && waited))) {
            u.nextAttack = t + u.kind.interval
            hit(u, target)
          }
        }
      } else if (u.kind.leash !== undefined) {
        // Nothing to fight in its camp: walk home.
        const to = sub(u.home, u.position)
        const dist = Math.hypot(to.x, to.y)
        if (dist > 40) {
          u.yaw = yawOf(to)
          if (step(u, flat(to), Math.min(u.kind.speed * speedFactor(u.npc.entity) * dt, dist))) moved = true
        }
      } else if (u.kind.followsOwner !== undefined) {
        // Nothing to fight: walk back to the owner.
        const home = u.owner?.pawn()
        if (home && home.health > 0) {
          const to = sub(home.position, u.position)
          const dist = Math.hypot(to.x, to.y)
          if (dist > u.kind.followsOwner) {
            u.yaw = yawOf(to)
            const stepLen = Math.min(u.kind.speed * speedFactor(u.npc.entity) * dt, dist - u.kind.followsOwner * 0.6)
            if (stepLen > 0 && step(u, flat(to), stepLen)) moved = true
          }
        }
      }
    }

    u.puppet?.setMoving(moved && !pushed, t)
    if (moved || lifted > 0 || pushed) {
      const pos = lifted > 0 ? { ...u.position, z: u.position.z + lifted } : u.position
      u.npc.move(pos, { pitch: 0, yaw: u.yaw + (lifted > 0 ? t * 720 : 0), roll: 0 })
    } else if (!stunned) {
      // Turn to face the target while standing.
      u.npc.move(u.position, { pitch: 0, yaw: u.yaw, roll: 0 })
    }
  }
}

/** clampCount keeps n within a sane mob count. */
export function clampCount(n: number): number {
  return clamp(Math.round(n), 0, 40)
}
