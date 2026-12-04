// Tab: take control of another of your bodies. Meepo's clones, Arc Warden's
// Tempest Double and Chaos Knight's phantasms are copies of the hero on the
// mob AI (mobs/kinds.ts, `controllable`). The mod can't put a player inside an
// NPC, so a switch swaps places: the hero appears where the copy stood, facing
// its way, with its share of health, and the copy takes the hero's old place
// and share. Since they look alike, that reads as Dota's unit selection.
//
// Tab is Deadlock's scoreboard action, heard on whatever key it is bound to
// (followAction); the heroes hide the scoreboard itself (the 'topBar' HUD
// part, heroes/simple.tsx). /tab does the same from chat.
import { damage, followAction, type Player } from 'modlock'

import { allUnits, type Unit } from '../mobs/ai'

/** lastOf is the entity each player (by slot) switched to last, so Tab cycles through them all. */
const lastOf = new Map<number, number>()

/** controlled lists player's living controllable units, oldest first. */
export function controlled(player: Player): Unit[] {
  return allUnits()
    .filter((u) => u.kind.controllable && u.owner?.slot === player.slot)
    .sort((a, b) => a.npc.entity - b.npc.entity)
}

/** switchUnit swaps player with their next unit; a reason when it can't. */
export function switchUnit(player: Player): string | undefined {
  const pawn = player.pawn()
  if (!pawn || pawn.health <= 0) return 'No hero to switch from'
  const mine = controlled(player)
  if (mine.length === 0) return 'No units to switch to'
  const last = lastOf.get(player.slot) ?? -1
  const next = mine.find((u) => u.npc.entity > last) ?? mine[0]
  lastOf.set(player.slot, next.npc.entity)
  const state = next.npc.read()
  if (!state || state.health <= 0) return 'That unit is gone'
  const here = pawn.position
  const facing = pawn.eyeAngles
  const myShare = pawn.health / Math.max(1, pawn.maxHealth)
  const theirShare = state.health / Math.max(1, state.maxHealth)
  // The hero goes where the copy stood, the copy where the hero stood.
  player.teleport(next.position, { pitch: facing.pitch, yaw: next.yaw, roll: 0 })
  next.position = here
  next.yaw = facing.yaw
  next.npc.move(here, { pitch: 0, yaw: facing.yaw, roll: 0 })
  // Each keeps the body's health: the copy gets the hero's share, the hero the copy's.
  next.npc.setHealth(Math.max(1, Math.round(myShare * state.maxHealth)), state.maxHealth)
  const want = Math.max(1, Math.round(theirShare * pawn.maxHealth))
  if (want > pawn.health) player.heal(want - pawn.health)
  else if (want < pawn.health) damage({ victim: pawn.entity, amount: pawn.health - want })
  return undefined
}

/** followTab makes the player's Tab (the scoreboard action) switch units. */
export function followTab(player: Player): void {
  followAction(player, 'scoreboard', (p, phase) => {
    if (phase === 'pressed') switchUnit(p)
  })
}

/** forgetControl drops a player's Tab cycle (they left). */
export function forgetControl(player: Player): void {
  lastOf.delete(player.slot)
}
