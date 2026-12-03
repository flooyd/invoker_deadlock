// Dota lane creeps fighting at mid: a Radiant wave (the player's side, team
// 2, south) and a Dire wave (team 3, north), each three melee and one ranged
// behind them, as Dota sends them. They start either side of the bridge over
// mid lane (world/lineup.ts: the lane runs north along x -166, the bridge
// spans y -200..200 at z ~650 over the lane floor at z ~248), walk into each
// other and fight underneath it.
//
// They are immortal for now (mobs/kinds.ts), practice targets for spells: the
// Dire creeps are enemies in core/targeting like any mob, so unit-target
// spells and areas hit them. Whenever one is missing (the first frame with a
// living player, a hot reload, a new world) it is put back at its start.
// On by default; /creeps off removes them.
import { log, pawns, type Vector } from 'modlock'

import { floorAt } from '../core/aim'
import { findTarget } from '../core/targeting'
import { removeUnit, spawnUnit, type Unit, type UnitKind, unitOf } from './ai'
import { kinds } from './kinds'
import { mobTeam } from './spawner'

/** radiantTeam is the player's side; direTeam the hostile one. */
export const radiantTeam = 2
export const direTeam = mobTeam

/**
 * laneX is where the waves walk: east of mid lane's middle (x -166), because
 * the bridge's footings stand in the lane on the Radiant side, around x -266
 * and -166 at y -300..-400 (the floor survey), and a creep walking north from
 * there got stuck on them. start is how far from the middle (y 0) each wave starts.
 */
const laneX = 0
const start = 450
/** spread is the distance between the melee creeps; behind is how far back the ranged one stands. */
const spread = 80
const behind = 130

interface Slot {
  readonly kind: UnitKind
  readonly team: number
  readonly at: Vector
  readonly yaw: number
  unit?: Unit
}

/** wave is one side's four creeps; north is +1 for the side that starts north and walks south. */
function wave(meleeKind: UnitKind, rangedKind: UnitKind, team: number, north: 1 | -1): Slot[] {
  const y = north * start
  const yaw = north > 0 ? -90 : 90
  return [
    ...[-1, 0, 1].map((i) => ({ kind: meleeKind, team, at: { x: laneX + i * spread, y, z: 300 }, yaw })),
    { kind: rangedKind, team, at: { x: laneX, y: y + north * behind, z: 300 }, yaw },
  ]
}

const slots: Slot[] = [...wave(kinds.radiantMelee, kinds.radiantRanged, radiantTeam, -1), ...wave(kinds.direMelee, kinds.direRanged, direTeam, 1)]

let on = true
let nextCheck = 0

/** setLaneCreeps turns the creeps on or off (off removes them). */
export function setLaneCreeps(enabled: boolean): void {
  on = enabled
  if (!enabled) for (const s of slots) if (s.unit && unitOf(s.unit.npc.entity)) removeUnit(s.unit)
}

export function laneCreepsOn(): boolean {
  return on
}

/** laneCreepsFrame puts back any missing creep, once a second, while a player is alive (main.ts calls it every frame). */
export function laneCreepsFrame(now: number): void {
  if (!on || now < nextCheck) return
  nextCheck = now + 1
  if (!pawns().some(({ pawn }) => pawn.health > 0)) return
  let made = 0
  for (const s of slots) {
    if (s.unit && unitOf(s.unit.npc.entity) && s.unit.diedAt === 0) continue
    const at = floorAt(s.at, 150, 400) ?? s.at
    s.unit = spawnUnit(s.kind, s.team, at, { yaw: s.yaw })
    if (s.unit) made++
  }
  if (made > 0) log('[creeps]', made, 'lane creeps sent to mid')
}

/**
 * creepReport logs every lane creep: where it is, its health, whether its
 * Dota model rides it, and whether the player's team can target it (the
 * headless check, modlock dev --no-game -- creepstest).
 */
export function creepReport(label: string): void {
  for (const s of slots) {
    const u = s.unit && unitOf(s.unit.npc.entity) ? s.unit : undefined
    const st = u?.npc.read()
    if (!u || !st) {
      log('[creeps]', label, s.kind.id, 'missing')
      continue
    }
    const p = st.position
    const targetable = findTarget(radiantTeam, u.npc.entity) !== undefined
    log('[creeps]', label, s.kind.id, `team ${u.team} at (${Math.round(p.x)}, ${Math.round(p.y)}, ${Math.round(p.z)}) hp ${st.health}/${st.maxHealth} model ${u.puppet ? 'yes' : 'no'} hits ${u.hits} player can target ${targetable ? 'yes' : 'no'}`)
  }
}
