// Roshan: Dota's boss, in Deadlock's Mid Boss pit under the mid bridge (the
// map's `neutral_camp_midboss`, its floor at z -832). He is a unit on the
// mob AI, on the neutral team (4), so both teams' heroes and summons are his
// enemies, leashed to his pit (`leash`): he fights whoever comes in and goes
// home when they leave.
//
// Dota's numbers: 6000 health, 75 damage a blow every 2 s (1.8 here), and
//   Bash (passive): 15% of his blows stun 1.65 s and deal 50 more;
//   Slam: every 10 s, 70 damage and a 50% slow for 4 s within 350;
//   Grab and Throw: picks up a hero within 300 and flings it, 200 damage
//     where it lands (here: a launch with setVelocity, the damage at once);
//   Revenge Roar: once he falls under half health, 50 damage and a 2 s
//     disarm within 600.
// When he dies the Aegis of the Immortal drops where he fell: walk over it
// to take it. Its holder's next lethal blow is cancelled; they rise again
// where they stand after 2.5 s at full health (Dota's 5 s reincarnation,
// shortened since the hero never actually dies). It expires after 5
// minutes, as in Dota. Roshan comes back 3 minutes after he falls (Dota: 8
// to 11), with roshan_spawn.
import { after, log, pawns, type Player, toast, type Vector, type WorldObject } from 'modlock'

import { floorAt } from '../core/aim'
import { dealDamage } from '../core/hits'
import { now } from '../core/clock'
import { dotaSound } from '../core/dotasound'
import { dotaFx, dotaOnly, play, playIf } from '../core/dotafx'
import { declare, model, sound, soundAtPoint } from '../core/effects'
import { add, flat, flatDistance, scale, sub } from '../core/math'
import { dotaModels, dotaScale } from '../core/models.gen'
import { dotaPuppet } from '../core/puppet'
import { disarm, slow, stun } from '../core/status'
import { enemiesOf, type Target } from '../core/targeting'
import { removeUnit, spawnUnit, type Unit, type UnitKind, unitOf } from './ai'

/** pitCenter is the Mid Boss camp's spot; the floor is found under it. */
const pitGuess: Vector = { x: 0, y: 0, z: -800 }
const neutralTeam = 4
const respawnSeconds = 180
const aegisSeconds = 300
const riseSeconds = 2.5

export const roshanFx = {
  bash: dotaOnly('particles/neutral_fx/roshan_bash.vpcf'),
  slam: dotaFx('particles/neutral_fx/roshan_slam.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  roar: dotaOnly('particles/neutral_fx/roshan_roar.vpcf'),
  spawn: dotaOnly('particles/neutral_fx/roshan_spawn.vpcf'),
  death: dotaOnly('particles/neutral_fx/roshan_death.vpcf'),
  aegisDropped: dotaOnly('particles/generic_gameplay/dropped_aegis.vpcf'),
  aegisRise: dotaOnly('particles/items_fx/aegis_respawn_timer.vpcf'),
  aegisBurst: dotaOnly('particles/items_fx/aegis_respawn.vpcf'),
  spotlight: dotaOnly('particles/neutral_fx/roshan_death_aegis_spotlight.vpcf'),
  linkens: dotaOnly('particles/items_fx/immunity_sphere.vpcf'),
}
export const roshanSound = {
  preAttack: dotaSound('Roshan.PreAttack', ''),
  attack: dotaSound('Roshan.Attack', ''),
  bash: dotaSound('Roshan.Bash', 'Damage.Send.Crit'),
  slam: dotaSound('Roshan.Slam', 'Abrams.Melee.Swing'),
  grab: dotaSound('Roshan.Grab', ''),
  throw: dotaSound('Roshan.Throw', ''),
  throwImpact: dotaSound('Roshan.Throw.Impact', ''),
  roar: dotaSound('Roshan.RevengeRoar', ''),
  roarLayer: dotaSound('Roshan.RevengeRoar.Layer', ''),
  grunt: dotaSound('Roshan.Grunt', ''),
  death: dotaSound('Roshan.Death', ''),
  aegisTimer: dotaSound('Aegis.Timer', ''),
  aegisExpire: dotaSound('Aegis.Expire', ''),
  reincarnate: dotaSound('Hero_SkeletonKing.Reincarnate', ''),
  linkens: dotaSound('DOTA_Item.LinkensSphere.Activate', ''),
  blink: dotaSound('DOTA_Item.BlinkDagger.Activate', ''),
}
export const aegisModel = declare(dotaModels.aegis.resource)

/** bash is Roshan's passive on each blow he lands. */
function bash(t: Target, u: Unit): void {
  if (Math.random() >= 0.15) return
  stun(t.entity, 1.65)
  dealDamage({ victim: t.entity, attacker: u.npc.entity, amount: 50, kind: 'attack' })
  playIf(roshanFx.bash, t.position, { parent: t.entity, seconds: 1.5 })
  sound(t.entity, roshanSound.bash)
}

export const roshanKind: UnitKind = {
  id: 'roshan',
  className: 'npc_super_neutral',
  unit: 'npc_super_neutral',
  health: 6000,
  speed: 270,
  range: 210,
  damage: 75,
  interval: 1.8,
  aggro: 900,
  leash: 1100,
  scripted: true,
  windup: 0.5,
  chest: 120,
  swingSound: roshanSound.preAttack,
  hitSound: roshanSound.attack,
  look: dotaPuppet('roshan', { attack: 'roshan_attack' }),
  onHit: bash,
}

interface Rosh {
  unit?: Unit
  /** on: /roshan keeps him in the pit (he comes back after he falls). */
  on: boolean
  backAt: number
  nextSlam: number
  nextGrab: number
  roared: boolean
  /** busyUntil: casting (a slam, a grab, the roar); no other cast starts meanwhile. */
  busyUntil: number
  home?: Vector
}

const rosh: Rosh = { on: false, backAt: 0, nextSlam: 0, nextGrab: 0, roared: false, busyUntil: 0 }

interface Aegis {
  prop?: WorldObject
  glow?: { remove(now?: boolean): void }
  at?: Vector
  /** holder is the player slot carrying it, until expires. */
  holder?: number
  expires: number
}

const aegis: Aegis = { expires: 0 }

/** wanted: Roshan keeps his pit (on by default, like the lane creeps; /roshan off). retryAt: a spawn the game refused tries again. */
let wanted = true
let retryAt = 0

/** setRoshanWanted turns him on or off for good (the headless tests run without him). */
export function setRoshanWanted(on: boolean): void {
  wanted = on
  if (!on) dismissRoshan()
}

export function roshanWanted(): boolean {
  return wanted
}

/** paused: the live Roshan steps out of his pit (a /cinema roshan take films its own). */
let paused = false

/** pauseRoshan takes him away while on, and lets him come back after. */
export function pauseRoshan(on: boolean): void {
  paused = on
  if (on && rosh.on) {
    dismissRoshan()
    rosh.backAt = 0
  }
}

/** pit is the floor of the Mid Boss pit. */
export function pit(): Vector {
  return floorAt(pitGuess, 200, 400) ?? { ...pitGuess, z: -832 }
}

/** roshan is the living Roshan, if he stands. */
export function roshan(): Unit | undefined {
  const u = rosh.unit && unitOf(rosh.unit.npc.entity)
  return u && u.diedAt === 0 ? u : undefined
}

/** summonRoshan puts Roshan in his pit (or at `at`); a reason when he can't come. */
export function summonRoshan(at?: Vector): string | undefined {
  dismissRoshan()
  rosh.on = true
  const home = at ?? pit()
  const u = spawnUnit(roshanKind, neutralTeam, home, { yaw: 90 }) ?? spawnUnit(roshanKind, 3, home, { yaw: 90 })
  if (!u) {
    rosh.on = false
    retryAt = now() + 10
    return 'Roshan could not spawn'
  }
  rosh.unit = u
  rosh.home = home
  rosh.roared = false
  rosh.nextSlam = now() + 4
  rosh.nextGrab = now() + 8
  playIf(roshanFx.spawn, home, { seconds: 4 })
  sound(u.puppet?.entity ?? u.npc.entity, roshanSound.grunt)
  log('[roshan] up at', Math.round(home.x), Math.round(home.y), Math.round(home.z), 'team', u.team)
  return undefined
}

/** dismissRoshan takes him (and a dropped Aegis) away; he stays away. */
export function dismissRoshan(): void {
  rosh.on = false
  const u = rosh.unit && unitOf(rosh.unit.npc.entity)
  if (u) removeUnit(u)
  rosh.unit = undefined
  clearDropped()
}

export function roshanOn(): boolean {
  return rosh.on
}

function clearDropped(): void {
  aegis.prop?.remove()
  aegis.glow?.remove(true)
  aegis.prop = undefined
  aegis.glow = undefined
  aegis.at = undefined
}

/** victims are his enemies within r of a point. */
function near(u: Unit, at: Vector, r: number): Target[] {
  return enemiesOf(u.team, false).filter((t) => t.entity !== u.npc.entity && flatDistance(t.position, at) <= r && Math.abs(t.position.z - at.z) < 300)
}

function slam(u: Unit, t: number): void {
  rosh.nextSlam = t + 10
  rosh.busyUntil = t + 1
  u.puppet?.play('roshan_slam', 1, t)
  after(0.47, () => {
    if (!roshan()) return
    const at = u.position
    play(roshanFx.slam, at, { points: { 1: { x: 350, y: 350, z: 350 } }, seconds: 3 })
    soundAtPoint(at, roshanSound.slam, 3)
    for (const v of near(u, at, 350)) {
      dealDamage({ victim: v.entity, attacker: u.npc.entity, amount: 70 })
      slow(v.entity, 4, 0.5)
    }
  })
}

function grab(u: Unit, prey: { player: Player; entity: number; position: Vector }, t: number): void {
  rosh.nextGrab = t + 14
  rosh.busyUntil = t + 2
  u.puppet?.play('grab', 2, t)
  sound(u.puppet?.entity ?? u.npc.entity, roshanSound.grab)
  stun(prey.entity, 1.4)
  after(0.9, () => {
    const pawn = prey.player.pawn()
    if (!roshan() || !pawn || pawn.health <= 0) return
    // Flung away from him, high: Dota's 1500 at most; here a launch.
    const away = flat(sub(pawn.position, u.position))
    const len = Math.hypot(away.x, away.y)
    const dir = len > 1 ? scale(away, 1 / len) : { x: 1, y: 0, z: 0 }
    sound(pawn.entity, roshanSound.throw)
    prey.player.teleport({ ...pawn.position, z: pawn.position.z + 6 }, pawn.eyeAngles, { x: dir.x * 900, y: dir.y * 900, z: 650 })
    after(1, () => {
      const p = prey.player.pawn()
      if (!p || p.health <= 0) return
      dealDamage({ victim: p.entity, attacker: u.npc.entity, amount: 200 })
      sound(p.entity, roshanSound.throwImpact)
    })
  })
}

function roar(u: Unit, t: number): void {
  rosh.roared = true
  rosh.busyUntil = t + 1.8
  u.puppet?.play('roar', 1.8, t)
  after(0.5, () => {
    if (!roshan()) return
    const at = u.position
    playIf(roshanFx.roar, at, { parent: u.puppet?.entity ?? u.npc.entity, seconds: 3 })
    sound(u.puppet?.entity ?? u.npc.entity, roshanSound.roar)
    sound(u.puppet?.entity ?? u.npc.entity, roshanSound.roarLayer)
    for (const v of near(u, at, 600)) {
      dealDamage({ victim: v.entity, attacker: u.npc.entity, amount: 50 })
      disarm(v.entity, 2)
    }
  })
}

/** fell is Roshan's death: his Dota death burst, then the Aegis where he lay. */
function fell(at: Vector, t: number): void {
  log('[roshan] fell')
  playIf(roshanFx.death, at, { seconds: 6 })
  soundAtPoint(at, roshanSound.death, 8)
  for (const { player } of pawns()) toast(player, 'Roshan has been slain', 4)
  rosh.backAt = t + respawnSeconds
  after(2, () => dropAegis(at))
}

function dropAegis(at: Vector): void {
  clearDropped()
  const spot = floorAt(at, 120, 300) ?? at
  aegis.at = spot
  aegis.prop = model({ resource: aegisModel, position: add(spot, { x: 0, y: 0, z: 10 }), facing: { pitch: 0, yaw: 90, roll: 0 }, scale: dotaScale * 1.4 })
  aegis.glow = playIf(roshanFx.aegisDropped, spot)
}

/** aegisHolder is the slot holding the Aegis now (undefined: nobody). */
export function aegisHolder(): number | undefined {
  return aegis.holder !== undefined && now() < aegis.expires ? aegis.holder : undefined
}

/**
 * aegisSaves is called with each hit on a hero: when the hit would kill the
 * Aegis holder, the Aegis is spent instead. They stand frozen and
 * untouchable while it glows, then rise at full health. True: cancel the hit.
 */
export function aegisSaves(victim: number, amount: number): boolean {
  if (aegisHolder() === undefined) return false
  const hero = pawns().find(({ pawn }) => pawn.entity === victim)
  if (!hero || hero.player.slot !== aegis.holder || amount < hero.pawn.health) return false
  aegis.holder = undefined
  const { player, pawn } = hero
  player.freeze(true)
  playIf(roshanFx.aegisRise, pawn.position, { points: { 1: { x: riseSeconds, y: 0, z: 0 } }, seconds: riseSeconds + 2 })
  sound(pawn.entity, roshanSound.aegisTimer)
  toast(player, 'The Aegis saves you', 3)
  after(riseSeconds, () => {
    player.freeze(false)
    const p = player.pawn()
    if (!p) return
    player.heal(p.maxHealth)
    playIf(roshanFx.aegisBurst, p.position, { seconds: 4 })
    sound(p.entity, roshanSound.reincarnate)
  })
  return true
}

/** roshanFrame runs his abilities, the Aegis pickup and his return. */
export function roshanFrame(t: number): void {
  // He takes his pit once a hero is alive in the world.
  if (wanted && !paused && !rosh.on && t >= retryAt && pawns().some(({ pawn }) => pawn.health > 0)) summonRoshan()
  const u = rosh.unit && unitOf(rosh.unit.npc.entity)
  if (rosh.unit && (!u || u.diedAt !== 0)) {
    const at = u?.position ?? rosh.unit.position
    rosh.unit = undefined
    fell(at, t)
  }
  if (!rosh.unit && rosh.on && rosh.backAt > 0 && t >= rosh.backAt) {
    rosh.backAt = 0
    summonRoshan(rosh.home)
  }
  const live = roshan()
  if (live) {
    const s = live.npc.read()
    const busy = t < rosh.busyUntil
    if (s && !rosh.roared && s.health < s.maxHealth * 0.5) roar(live, t)
    else if (!busy && t >= rosh.nextSlam && near(live, live.position, 350).length > 0) slam(live, t)
    else if (!busy && t >= rosh.nextGrab) {
      const prey = pawns()
        .filter(({ pawn }) => pawn.health > 0 && pawn.team !== live.team && flatDistance(pawn.position, live.position) <= 300)
        .map(({ player, pawn }) => ({ player, entity: pawn.entity, position: pawn.position }))[0]
      if (prey) grab(live, prey, t)
    }
  }
  // The dropped Aegis: the first hero to step on it takes it.
  if (aegis.at) {
    for (const { player, pawn } of pawns()) {
      if (pawn.health <= 0 || flatDistance(pawn.position, aegis.at) > 90 || Math.abs(pawn.position.z - aegis.at.z) > 150) continue
      aegis.holder = player.slot
      aegis.expires = t + aegisSeconds
      clearDropped()
      sound(pawn.entity, roshanSound.aegisTimer)
      for (const o of pawns()) toast(o.player, o.player.slot === player.slot ? 'You have the Aegis of the Immortal' : 'The Aegis of the Immortal has been taken', 4)
      break
    }
  }
  if (aegis.holder !== undefined && t >= aegis.expires) {
    const p = pawns().find(({ player }) => player.slot === aegis.holder)
    if (p) {
      sound(p.pawn.entity, roshanSound.aegisExpire)
      toast(p.player, 'The Aegis has expired', 3)
    }
    aegis.holder = undefined
  }
}

/** forgetRoshan drops the registry without touching entities (the world went away). */
export function forgetRoshan(): void {
  rosh.unit = undefined
  rosh.on = false
  rosh.backAt = 0
  aegis.prop = undefined
  aegis.glow = undefined
  aegis.at = undefined
}
