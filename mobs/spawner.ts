// Keeps the streets busy: hostile mobs around the living players, topped up
// once a second. Off by default (defaultMobs = 0); /mobs N turns it on. With no saved spawn points it spawns in a ring 1100 to 1700
// units from a random player, on the same street level; /addspawn saves the
// spot you stand on, and saved spots are used instead (nearest few to a
// player). Mobs that wander off or get stuck are recycled.
import { pawns, readFile, trace, Layers, type Vector, writeFile, log } from 'modlock'

import { now } from '../core/clock'
import { declare, fx, sized } from '../core/effects'
import { add, rotateFlat } from '../core/math'
import { allUnits, removeUnit, spawnUnit, type Unit, type UnitKind } from './ai'
import { kinds } from './kinds'

/** mobTeam is the hostile side; players play on team 2. */
export const mobTeam = 3
const spotsFile = 'spawns.json'
const spawnFx = declare('particles/abilities/inferno/inferno_afterburn_explode.vpcf')

/**
 * defaultMobs is how many hostile mobs the spawner keeps around at start.
 * Spawning is off for now (0); `/mobs 10` turns it back on in game, and a
 * hot reload resets it to this value.
 */
const defaultMobs = 0

let wanted = defaultMobs
let nextCheck = 0
let kills = 0
let spots: Vector[] = loadSpots()

export function setWanted(n: number): void {
  wanted = n
  if (n === 0) for (const u of hostile()) removeUnit(u)
}

export function wantedMobs(): number {
  return wanted
}

/** hostile are the spawner's own mobs: not the Dire lane creeps (mobs/creeps.ts), which share the team. */
function hostile(): Unit[] {
  return allUnits().filter((u) => u.team === mobTeam && !u.kind.fightsUnits)
}

function loadSpots(): Vector[] {
  try {
    const text = readFile(spotsFile)
    return text ? (JSON.parse(text) as Vector[]) : []
  } catch {
    return []
  }
}

/** addSpot saves a spawn point; returns how many are saved. */
export function addSpot(at: Vector): number {
  spots.push({ x: Math.round(at.x), y: Math.round(at.y), z: Math.round(at.z) })
  if (!writeFile(spotsFile, JSON.stringify(spots))) log('[spawner] writeFile refused; spot kept until restart')
  return spots.length
}

export function clearSpots(): void {
  spots = []
  writeFile(spotsFile, '[]')
}

export function spotCount(): number {
  return spots.length
}

/** noteKill counts a mob kill; every tenth brings a brute. */
export function noteMobKill(): number {
  return ++kills
}

function pickKind(): UnitKind {
  if (kills > 0 && kills % 10 === 0 && !hostile().some((u) => u.kind === kinds.brute)) return kinds.brute
  const r = Math.random()
  return r < 0.55 ? kinds.trooper : r < 0.85 ? kinds.neutral : kinds.gangster
}

/** ringSpot finds open street near center, or undefined after a few tries. */
function ringSpot(center: Vector): Vector | undefined {
  for (let i = 0; i < 6; i++) {
    const dir = rotateFlat({ x: 1, y: 0, z: 0 }, Math.random() * 360)
    const dist = 1100 + Math.random() * 600
    const probe = add(center, { x: dir.x * dist, y: dir.y * dist, z: 0 })
    const down = trace({
      start: { ...probe, z: center.z + 250 },
      end: { ...probe, z: center.z - 400 },
      layers: Layers.solid | Layers.playerClip,
    })
    if (!down || down.startSolid) continue
    if (Math.abs(down.position.z - center.z) > 220) continue
    // Open sky (or at least head room) above the spot, so it isn't inside a wall.
    const up = trace({ start: { ...down.position, z: down.position.z + 8 }, end: { ...down.position, z: down.position.z + 120 }, layers: Layers.solid })
    if (up && !up.startSolid) continue
    return down.position
  }
  return undefined
}

function savedSpot(center: Vector): Vector | undefined {
  const near = spots
    .map((s) => ({ s, d: Math.hypot(s.x - center.x, s.y - center.y) }))
    .filter(({ d }) => d > 700 && d < 3500)
    .sort((a, b) => a.d - b.d)
    .slice(0, 4)
  return near.length ? near[Math.floor(Math.random() * near.length)].s : undefined
}

/** runSpawner tops up mobs once a second and recycles strays. */
export function runSpawner(): void {
  const t = now()
  if (t < nextCheck) return
  nextCheck = t + 1

  // Not p.hero !== 0: a bot's pawn reads hero 0 while alive (NOTES.md), and
  // with no one "living" every mob counted as far from everyone and was removed.
  const living = pawns()
    .map(({ pawn }) => pawn)
    .filter((p) => p.health > 0 && p.team !== mobTeam)
  const mobs = hostile()

  // Recycle mobs far from everyone or stuck for long.
  for (const u of mobs) {
    const nearest = Math.min(...living.map((p) => Math.hypot(p.position.x - u.position.x, p.position.y - u.position.y)), Infinity)
    if (nearest > 4500 || u.stuckFor > 6) {
      log('[spawner] recycled', u.kind.id, nearest > 4500 ? `${Math.round(nearest)}u from the nearest player` : 'stuck')
      removeUnit(u)
    }
  }
  if (living.length === 0 || wanted === 0) return

  // Up to two new mobs per second.
  let count = hostile().length
  for (let i = 0; i < 2 && count < wanted; i++) {
    const who = living[Math.floor(Math.random() * living.length)]
    const at = savedSpot(who.position) ?? ringSpot(who.position)
    if (!at) continue
    const kind = pickKind()
    const yaw = (Math.atan2(who.position.y - at.y, who.position.x - at.x) * 180) / Math.PI
    if (spawnUnit(kind, mobTeam, at, { yaw })) {
      count++
      fx(spawnFx, at, 2, sized(90))
    }
  }
}

/** resetSpawner forgets the kill count, as a world reload does. */
export function resetSpawner(): void {
  kills = 0
  nextCheck = 0
}
