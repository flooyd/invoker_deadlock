// AI enemy and allied heroes: /enemies and /allies put AI heroes
// (bots/hero.ts) in the game that play their real kits and keep coming back.
//
//   /enemies 3                three random Dire heroes, 1400 in front of you
//   /enemies pudge lion       these two (names of several words work: legion commander)
//   /allies 2 [heroes]        Radiant heroes that fight beside you
//   /enemies off, /allies off, /bots off
//
// Enemies hunt the nearest enemy hero within 4000 (you, your allies) and
// fight enemy mob units near them; they ignore the lane creeps, which can't
// die. Each carries two random Dota items (items/) and uses them: Blink in,
// Black King Bar when hurt, Dagon and Scythe at you. Each one that dies comes back at its spot 3 s later (Deadlock's
// respawn, then a teleport). The game takes about ten bots: past that it
// refuses, and the reply says how many came.
import { log, type Player, type Vector } from 'modlock'

import { floorAt } from '../core/aim'
import { add, forward, scale } from '../core/math'
import type { HeroDefinition } from '../heroes/hero'
import { heroById, heroes } from '../heroes/index'
import { randomItems } from '../items'
import { AiHero, aiHeroes } from './hero'

const squads: Record<'enemies' | 'allies', AiHero[]> = { enemies: [], allies: [] }

/** pickHeroes reads hero names (ids or names, several words included) and fills up to count at random (not the avoided ids, while others are left). */
export function pickHeroes(words: readonly string[], count: number, avoid: readonly string[] = []): HeroDefinition[] | string {
  const playable = (d: HeroDefinition | undefined) => (d?.ai && d.look ? d : undefined)
  const picked: HeroDefinition[] = []
  for (let i = 0; i < words.length; ) {
    let found: HeroDefinition | undefined
    let n = Math.min(3, words.length - i)
    for (; n >= 1 && !found; n--) found = playable(heroById(words.slice(i, i + n).join(' ')))
    if (!found) return `No hero "${words[i]}". Heroes: ${heroes.filter((h) => playable(h)).map((h) => h.id).join(', ')}`
    picked.push(found)
    i += n + 1
  }
  const pool = heroes.filter((h) => playable(h))
  while (picked.length < count && pool.length) {
    const fresh = pool.filter((h) => !picked.includes(h) && !avoid.includes(h.id))
    const from = fresh.length ? fresh : pool
    picked.push(from[Math.floor(Math.random() * from.length)])
  }
  return picked
}

/**
 * addSquad puts AI heroes on a side near the player: enemies 1400 ahead,
 * allies beside them. Returns the reply.
 */
export function addSquad(side: 'enemies' | 'allies', player: Player, words: readonly string[]): string {
  const pawn = player.pawn()
  if (!pawn || pawn.health <= 0) return 'Be alive first'
  const n = Number(words.find((w) => /^\d+$/.test(w)) ?? '0')
  const names = words.filter((w) => !/^\d+$/.test(w))
  const picked = pickHeroes(names, Math.max(names.length ? 0 : 1, n))
  if (typeof picked === 'string') return picked
  const yaw = pawn.eyeAngles.yaw
  const ahead = forward({ pitch: 0, yaw, roll: 0 })
  const right = forward({ pitch: 0, yaw: yaw - 90, roll: 0 })
  const team = side === 'enemies' ? 3 : 2
  const came: string[] = []
  picked.forEach((def, i) => {
    const k = i - (picked.length - 1) / 2
    const out = side === 'enemies' ? 1400 : 250
    const spot: Vector = add(add(pawn.position, scale(ahead, out)), scale(right, k * 180 + (side === 'allies' ? 220 : 0)))
    const at = floorAt(spot, 300, 600) ?? spot
    const h = AiHero.add({ def, team, spot: { position: at, yaw: side === 'enemies' ? yaw + 180 : yaw }, respawns: true, hunt: 4000, items: randomItems(2) })
    if (!h) return
    squads[side].push(h)
    came.push(def.name)
  })
  log('[bots]', side, came.join(', '))
  if (!came.length) return 'The game refused the bots (it takes about ten)'
  const short = picked.length - came.length
  return `${side === 'enemies' ? 'Enemies' : 'Allies'}: ${came.join(', ')}${short ? ` (${short} refused: the game is full)` : ''}. /${side} off sends them away.`
}

/** clearSquad sends one side's AI heroes away (or both). */
export function clearSquad(side?: 'enemies' | 'allies'): number {
  let n = 0
  for (const s of side ? [side] : (['enemies', 'allies'] as const)) {
    for (const h of squads[s]) h.remove()
    n += squads[s].length
    squads[s] = []
  }
  return n
}

export function squadReport(): string {
  const line = (s: 'enemies' | 'allies') => squads[s].map((h) => `${h.def.name}${h.alive ? '' : ' (dead)'}`).join(', ') || 'none'
  return `Enemies: ${line('enemies')}. Allies: ${line('allies')}.`
}

/** squadHeroes are the ids of every AI hero in play: squads, /match, the rematch (their standing NPCs step aside). */
export function squadHeroes(): string[] {
  return aiHeroes().map((h) => h.def.id)
}

/** forgetSquads drops them (a new world: the bots are gone). */
export function forgetSquads(): void {
  squads.enemies = []
  squads.allies = []
}
