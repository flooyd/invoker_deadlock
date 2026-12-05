// The live rematch: /rematch plays the last cinema battle for real. The same
// heroes, on the same sides, start where the film stood them, as AI heroes
// (bots/hero.ts) fighting with their real kits. Nothing is staged: who wins
// is decided by the fight.
//
//   /rematch                the last /cinema epic, /cinema 10 or /cinema roshan
//   /rematch h1 h2 h3 h4    a 2v2 of these (ten names: a 5v5), the first half Radiant
//   /rematch join ...       you play the first Radiant hero yourself
//   /rematch off            ends it (the bots leave)
//
// After /cinema roshan the rematch goes to Roshan's pit: the four Radiant
// heroes (Invoker first) take on the live Roshan (mobs/roshan.ts); the two
// Dire wait in the north tunnel and come in when Roshan is under half
// health, or after 25 s. Radiant wins when Roshan and both Dire are down;
// he drops a real Aegis, which any hero (a bot too) can take.
//
// A rematch starts with a gather (the bots join and are put on their spots,
// at most 20 s), a countdown (3, 2, 1, Fight!), then the fight. A hero that
// dies is out. The last side standing wins; the bots leave 8 s later.
import { log, pawns, type Player, toast, type Vector } from 'modlock'

import { floorAt } from '../core/aim'
import { dotaOnly, playIf } from '../core/dotafx'
import { sound } from '../core/effects'
import { add, forward, scale } from '../core/math'
import type { Target } from '../core/targeting'
import { speak } from '../core/voice'
import { battleSpots, type EpicHero } from '../cinema'
import type { HeroDefinition } from '../heroes/hero'
import { heroById } from '../heroes/index'
import { pit, roshan, roshanSound, summonRoshan } from '../mobs/roshan'
import { AiHero, type Spot } from './hero'

/** Film is a battle the cinema played, to be rematched. */
export type Film = { readonly kind: 'epic'; readonly heroes: readonly EpicHero[] } | { readonly kind: 'roshan'; readonly invoker: EpicHero; readonly others: readonly EpicHero[] }

interface Entrant {
  readonly slot: string
  readonly def: HeroDefinition
  readonly team: number
  readonly spot: Spot
  ai?: AiHero
  /** human: the player playing this hero (/rematch join). */
  human?: Player
  out: boolean
}

type Phase = 'gather' | 'countdown' | 'fight' | 'over'

interface Match {
  readonly film: Film
  readonly entrants: Entrant[]
  phase: Phase
  since: number
  /** dire: the Roshan rematch's ambushers have come in. */
  ambushed: boolean
  ambushSpots: Spot[]
  /** said is the countdown number last shown. */
  said?: number
}

let match: Match | undefined

const blinkIn = dotaOnly('particles/items_fx/blink_dagger_end.vpcf')
const radiant = 2
const dire = 3

const yawVector = (yaw: number): Vector => forward({ pitch: 0, yaw, roll: 0 })
const onFloor = (v: Vector): Vector => floorAt(v, 200, 400) ?? v

function humans(): Player[] {
  return pawns()
    .map(({ player }) => player)
    .filter((p) => p.connection()?.bot === false)
}

function tell(text: string, seconds = 2): void {
  for (const p of humans()) toast(p, text, seconds)
}

export function rematchOn(): boolean {
  return match !== undefined
}

/** rematchFighters are the heroes in the rematch (their ids), so the standing NPCs of those heroes step aside. */
export function rematchHeroes(): string[] {
  return match ? match.entrants.map((e) => e.def.id) : []
}

/**
 * startRematch plays film live. join: the player takes the first Radiant
 * hero, through takeOver (main.ts switches their hero and moves them to the
 * spot). A string is why it couldn't.
 */
export function startRematch(film: Film, t: number, joiner?: { player: Player; takeOver: (id: string, spot: Spot) => string | undefined }): string | undefined {
  stopRematch('restart')
  const entrants: Entrant[] = []
  const ambushSpots: Spot[] = []
  if (film.kind === 'epic') {
    const spots = battleSpots(film.heroes.length)
    const n = film.heroes.length / 2
    film.heroes.forEach((h, i) => {
      const slot = i < n ? `a${i + 1}` : `b${i - n + 1}`
      const def = heroById(h.id)
      const m = spots.get(slot)
      if (def && m) entrants.push({ slot, def, team: i < n ? radiant : dire, spot: { position: m.at, yaw: m.yaw }, out: false })
    })
  } else {
    // Roshan's pit: the Radiant at its south mouth facing him, the Dire in the north tunnel.
    const p = pit()
    const north = yawVector(90)
    const east = yawVector(0)
    const radiantHeroes = [film.invoker, ...film.others.slice(0, 3)]
    radiantHeroes.forEach((h, i) => {
      const def = heroById(h.id)
      const at = onFloor(add(add(p, scale(north, -650)), scale(east, (i - 1.5) * 150)))
      if (def) entrants.push({ slot: `a${i + 1}`, def, team: radiant, spot: { position: at, yaw: 90 }, out: false })
    })
    film.others.slice(3, 5).forEach((h, i) => {
      const def = heroById(h.id)
      const at = onFloor(add(add(p, scale(north, 1050)), scale(east, (i ? 1 : -1) * 120)))
      if (def) entrants.push({ slot: `b${i + 1}`, def, team: dire, spot: { position: at, yaw: 270 }, out: false })
      // Where they blink in: either side of the Radiant.
      ambushSpots.push({ position: onFloor(add(add(p, scale(north, -350)), scale(east, (i ? 1 : -1) * 520))), yaw: i ? 180 : 0 })
    })
    if (!roshan()) summonRoshan()
  }
  if (entrants.length < 2) return 'Nothing to rematch'
  if (joiner) {
    const first = entrants[0]
    const why = joiner.takeOver(first.def.id, first.spot)
    if (why) return why
    first.human = joiner.player
  }
  for (const e of entrants) {
    if (e.human) continue
    e.ai = AiHero.add({ def: e.def, team: e.team, spot: e.spot, respawns: false, foes: () => foesOf(e), hunt: 4000 })
    if (e.ai) e.ai.active = false
    else e.out = true
  }
  match = { film, entrants, phase: 'gather', since: t, ambushed: false, ambushSpots }
  log('[rematch]', film.kind, entrants.map((e) => `${e.slot}:${e.def.id}${e.human ? '(you)' : ''}`).join(' '))
  tell(film.kind === 'roshan' ? 'Rematch: Roshan' : `Rematch: ${entrants.filter((e) => e.team === radiant).map((e) => e.def.name).join(' & ')} vs ${entrants.filter((e) => e.team === dire).map((e) => e.def.name).join(' & ')}`, 4)
  return undefined
}

/** forgetRematch drops it without touching the bots (a new world: they're gone). */
export function forgetRematch(): void {
  match = undefined
}

/** stopRematch ends the rematch now: the bots leave. */
export function stopRematch(why: string): boolean {
  const m = match
  if (!m) return false
  match = undefined
  for (const e of m.entrants) e.ai?.remove()
  log('[rematch] over:', why)
  return true
}

/** foesOf: who an entrant may fight: the other side's entrants still in, and Roshan in his rematch. */
function foesOf(me: Entrant): Target[] {
  const m = match
  if (!m || m.phase !== 'fight') return []
  const out: Target[] = []
  for (const e of m.entrants) {
    if (e.team === me.team || e.out) continue
    const pawn = e.human ? e.human.pawn() : e.ai?.alive ? e.ai.pawn : undefined
    if (pawn && pawn.health > 0) out.push({ entity: pawn.entity, position: pawn.position, team: e.team, kind: 'hero' })
  }
  // Roshan is the Radiant's quarry (and the Dire's, once they're in).
  const r = m.film.kind === 'roshan' ? roshan() : undefined
  if (r && (me.team === radiant || m.ambushed)) out.push({ entity: r.npc.entity, position: r.position, team: r.team, kind: 'mob' })
  return out
}

/** inPlay: an entrant still fighting. */
function inPlay(e: Entrant): boolean {
  if (e.out) return false
  if (e.human) return (e.human.pawn()?.health ?? 0) > 0 || e.human.pawn() === undefined
  return e.ai !== undefined && e.ai.state !== 'out'
}

export function rematchFrame(t: number): void {
  const m = match
  if (!m) return
  if (m.phase === 'gather') {
    const ready = m.entrants.every((e) => e.human || !e.ai || e.ai.alive)
    if (ready || t - m.since > 20) {
      m.phase = 'countdown'
      m.since = t
      for (const e of m.entrants) e.ai?.place(t)
    }
    return
  }
  if (m.phase === 'countdown') {
    const left = 3 - Math.floor(t - m.since)
    if (left !== m.said && left > 0) {
      m.said = left
      tell(String(left), 0.9)
    }
    if (t - m.since >= 3) {
      m.phase = 'fight'
      m.since = t
      tell('Fight!', 1.5)
      for (const e of m.entrants) {
        // In the Roshan rematch the Dire wait for the ambush.
        if (e.ai && (m.film.kind !== 'roshan' || e.team === radiant)) e.ai.engage(t)
      }
    }
    return
  }
  if (m.phase === 'over') {
    if (t - m.since > 8) stopRematch('done')
    return
  }
  // The fight: deaths are final.
  for (const e of m.entrants) {
    if (e.out) continue
    if (e.human) {
      const pawn = e.human.pawn()
      if (pawn && pawn.health <= 0) e.out = true
    } else if (!e.ai || e.ai.state === 'out' || e.ai.state === 'dead') e.out = true
  }
  if (m.film.kind === 'roshan' && !m.ambushed) {
    const r = roshan()
    const s = r?.npc.read()
    if (t - m.since > 25 || !r || (s && s.health < s.maxHealth * 0.5)) ambush(m, t)
  }
  const sideIn = (team: number) => m.entrants.some((e) => e.team === team && inPlay(e))
  const roshanUp = m.film.kind === 'roshan' && roshan() !== undefined
  const radiantIn = sideIn(radiant)
  const direIn = sideIn(dire)
  if (radiantIn && (direIn || roshanUp)) return
  const winner = radiantIn ? 'Radiant' : direIn ? 'Dire' : roshanUp ? 'Roshan' : 'Nobody'
  m.phase = 'over'
  m.since = t
  tell(winner === 'Roshan' ? 'Roshan stands. The Radiant have fallen.' : winner === 'Nobody' ? 'Nobody is left standing' : `${winner} Victory`, 5)
  log('[rematch] winner', winner)
  for (const e of m.entrants) {
    if (!inPlay(e)) continue
    const pawn = e.human?.pawn() ?? e.ai?.pawn
    speak(pawn?.entity, e.def.id, 'kill', 1, 0)
    if (e.ai) e.ai.active = false
  }
}

/** ambush: the Dire blink in beside the Radiant and join the fight. */
function ambush(m: Match, t: number): void {
  m.ambushed = true
  tell('Ambush!', 2)
  m.entrants
    .filter((e) => e.team === dire && e.ai)
    .forEach((e, i) => {
      const spot = m.ambushSpots[i] ?? e.spot
      e.ai!.place(t, spot)
      e.ai!.player.teleport(spot.position, { pitch: 0, yaw: spot.yaw, roll: 0 })
      playIf(blinkIn, spot.position, { seconds: 2 })
      sound(e.ai!.pawn?.entity, roshanSound.blink)
      e.ai!.engage(t)
    })
  log('[rematch] the Dire ambush at', t.toFixed(1))
}

let otherToughness: (victim: number) => number = () => 1

/** setMatchToughness gives the share of a hit outside a rematch (bots/match.ts: /match heroes take half). */
export function setMatchToughness(f: (victim: number) => number): void {
  otherToughness = f
}

/**
 * toughness is the share of a hit a rematch hero takes: 0.4, as if it had
 * Dota's health (about 2.5 times a Deadlock hero's), so a fight lasts and
 * every spell gets cast; Roshan in his rematch 0.5. 1 for everyone else.
 */
export function rematchToughness(victim: number): number {
  const m = match
  if (!m) return otherToughness(victim)
  // Roshan holds out longer against four heroes: half of each hit.
  if (m.film.kind === 'roshan' && roshan()?.npc.entity === victim) return 0.5
  for (const e of m.entrants) {
    const pawn = e.human ? e.human.pawn() : e.ai?.pawn
    if (pawn?.entity === victim) return 0.4
  }
  return 1
}

/** rematchReport is one line on the rematch for /rematch with no film. */
export function rematchReport(): string {
  const m = match
  if (!m) return 'No rematch'
  return `${m.phase}: ${m.entrants.map((e) => `${e.def.name}${e.human ? ' (you)' : ''} ${inPlay(e) ? 'in' : 'out'}`).join(', ')}`
}

/** inRematch reports whether a player (a human who joined, or a bot) is in the rematch. */
export function inRematch(player: Player): boolean {
  return match?.entrants.some((e) => e.human?.slot === player.slot || e.ai?.player.slot === player.slot) ?? false
}
