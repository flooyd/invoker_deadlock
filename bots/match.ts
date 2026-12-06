// /match: a 6v6 on the map's three lanes. Five AI allies and you (team 2,
// Amber's base in the south) against six AI enemies (team 3, Sapphire's in
// the north), two per lane per side; you take a slot in a lane of your
// choice, an AI ally the other. Each AI hero (bots/hero.ts) walks its lane
// (world/lanes.ts: the map's trooper lane curves) from its base to the
// front, fights the enemy heroes and units near its lane, runs home under
// 30% health (healed to full in its base), and after a death comes back in
// its base and walks out again.
//
//   /match [west|mid|east] [heroes...]   allies first (5), then enemies (6); the rest at random
//   /match status, /match off
//
// The front is a little short of the lane's middle (47% of its length);
// with both of a lane's enemies dead, the side pushes to 60%. Match heroes
// (and you, while it lasts) take half of each hit (setMatchToughness), so
// a lane fight outlasts a few spells. The game takes a limited number of
// bots: they join in rounds (one per side per lane, then the second), so
// a refusal leaves the lanes even, and the reply says how many came.
import { addBot, after, type KillEvent, log, type Pawn, type Player, type Vector } from 'modlock'

import { floorAt } from '../core/aim'
import { flatDistance } from '../core/math'
import type { Target } from '../core/targeting'
import type { HeroDefinition } from '../heroes/hero'
import { randomItems } from '../items'
import { Lane, laneByWord, type LaneName, laneNames } from '../world/lanes'
import { startsAtMid } from '../world/lineup'
import { clearSquad, pickHeroes } from './enemies'
import { AiHero, aiHeroes, type Route } from './hero'
import { setMatchToughness, stopRematch } from './rematch'

const radiant = 2
const dire = 3
/** front is where a side holds its lane (share of the lane from its own base); push, with the lane's enemies dead. */
const front = 0.47
const push = 0.6
/** reach: how far from its lane's curve a foe may be; deep: how far into the enemy's half it follows one. */
const reach = 1300
const deep = 0.75

interface Member {
  /** name is the hero's name ('You' for the player). */
  readonly name: string
  readonly team: number
  readonly lane: LaneName
  readonly route: LaneRoute
  /** ai is the AI hero; undefined for the human player. */
  readonly ai?: AiHero
  readonly player: Player
  kills: number
  deaths: number
  /** entity is its hero's entity, the last seen while alive (kills are credited by it). */
  entity?: number
  wasAlive: boolean
}

interface Match {
  readonly members: Member[]
  readonly asked: number
  joined: number
}

let match: Match | undefined
/** midBefore is /mid's setting before the match: in a match you respawn in your base. */
let midBefore: boolean | undefined

function pawnOf(m: Member): Pawn | undefined {
  return m.ai ? m.ai.pawn : m.player.pawn()
}

function aliveMember(m: Member): boolean {
  if (m.ai) return m.ai.alive
  const p = m.player.pawn()
  return p !== undefined && p.health > 0
}

/** LaneRoute keeps an AI hero to its lane: walk to the front, fight near the lane, run home hurt. */
class LaneRoute implements Route {
  private home = false

  constructor(
    readonly lane: Lane,
    readonly team: number,
  ) {}

  /** hold is the arc it holds now: the front, or further with its lane's enemies all down. */
  hold(): number {
    const m = match
    const foes = m?.members.filter((x) => x.team !== this.team && x.lane === this.lane.name) ?? []
    const open = foes.length > 0 && !foes.some(aliveMember)
    return this.lane.length * (open ? push : front)
  }

  goal(pawn: Pawn): Vector {
    const at = this.lane.locate(pawn.position)
    if (this.home) return at.arc < 600 ? this.lane.base : this.lane.at(at.arc - 300)
    const hold = this.hold()
    if (at.arc < hold - 150) return this.lane.at(Math.min(hold, at.arc + 300))
    if (at.arc > hold + 500) return this.lane.at(at.arc - 300)
    return this.lane.at(hold)
  }

  fights(foe: Target): boolean {
    const at = this.lane.locate(foe.position)
    return at.off < reach && at.arc < this.lane.length * deep
  }

  fleeing(pawn: Pawn): boolean {
    const share = pawn.health / Math.max(1, pawn.maxHealth)
    if (!this.home && share < 0.3) this.home = true
    if (this.home && flatDistance(pawn.position, this.lane.base) < 700) {
      // Home: its base heals it (Dota's fountain), and it walks out again.
      this.home = false
      if (pawn.health < pawn.maxHealth) this.playerHeal?.(pawn.maxHealth - pawn.health)
    }
    return this.home
  }

  /** playerHeal heals the hero (set when its AI hero is made). */
  playerHeal?: (amount: number) => void

  /** state is for the reports: home or holding. */
  get running(): boolean {
    return this.home
  }
}

/** matchOn reports whether a match is running. */
export function matchOn(): boolean {
  return match !== undefined
}

/**
 * startMatch starts a 6v6 with the player in a Radiant lane. words: an
 * optional lane, then hero names (allies first). Returns the reply.
 */
export function startMatch(player: Player, words: readonly string[], playerHero?: string): string {
  const pawn = player.pawn()
  if (!pawn || pawn.health <= 0) return 'Be alive first'
  const laneWord = words.find((w) => laneByWord(w) !== undefined)
  const mine: LaneName = laneWord ? laneByWord(laneWord)! : laneNames[Math.floor(Math.random() * laneNames.length)]
  const names = words.filter((w) => w !== laneWord)
  const picked = pickHeroes(names, 11, playerHero ? [playerHero] : [])
  if (typeof picked === 'string') return picked
  // A clean slate: the other AI heroes leave (the game's bot slots are few).
  stopMatch()
  clearSquad()
  stopRematch('/match')
  const allies = picked.slice(0, 5)
  const enemies = picked.slice(5, 11)
  // Seats: two per lane per side; the player's lane has one AI ally.
  type Seat = { def: HeroDefinition; team: number; lane: LaneName; slot: number }
  const rounds: Seat[][] = [[], []]
  let a = 0
  let e = 0
  for (const lane of laneNames) {
    const ours = lane === mine ? 1 : 2
    for (let i = 0; i < 2; i++) {
      if (i < ours) rounds[i].push({ def: allies[a++], team: radiant, lane, slot: lane === mine ? 2 : i + 1 })
      rounds[i].push({ def: enemies[e++], team: dire, lane, slot: i + 1 })
    }
  }
  const m: Match = { members: [], asked: 11, joined: 0 }
  match = m
  midBefore = startsAtMid.on
  startsAtMid.on = false
  // The player: slot 1 of their lane, in their base.
  const lane = new Lane(mine, 1, radiant)
  m.members.push({ name: 'You', team: radiant, lane: mine, route: new LaneRoute(lane, radiant), player, kills: 0, deaths: 0, wasAlive: true })
  const start = floorAt(lane.base, 300, 600) ?? lane.base
  player.teleport(start, { pitch: 0, yaw: yawTo(lane.base, lane.points[1]), roll: 0 })
  let refused = false
  for (const round of rounds) {
    for (const s of round) {
      if (refused) break
      const route = new LaneRoute(new Lane(s.lane, s.slot, s.team), s.team)
      const base = route.lane.base
      const ai = AiHero.add({
        def: s.def,
        team: s.team,
        spot: { position: floorAt(base, 300, 600) ?? base, yaw: yawTo(base, route.lane.points[1]) },
        respawns: true,
        hunt: 1800,
        items: randomItems(2),
        route,
      })
      if (!ai) {
        refused = true
        break
      }
      route.playerHeal = (n) => ai.player.heal(n)
      m.members.push({ name: s.def.name, team: s.team, lane: s.lane, route, ai, player: ai.player, kills: 0, deaths: 0, wasAlive: false })
      m.joined++
    }
  }
  log('[match] joined', m.joined, 'of', m.asked, 'bots; you in', mine)
  const short = m.asked - m.joined
  const lanes = laneNames.map((l) => `${l}: ${side(m, l, radiant)} vs ${side(m, l, dire)}`).join(' · ')
  return `Match! You take ${mine} lane. ${lanes}.${short ? ` The game took only ${m.joined} of 11 bots, so ${short} seat${short > 1 ? 's are' : ' is'} empty.` : ''} /match off ends it.`
}

function side(m: Match, lane: LaneName, team: number): string {
  return m.members.filter((x) => x.lane === lane && x.team === team).map((x) => x.name).join(' + ') || 'nobody'
}

const yawTo = (a: Vector, b: Vector): number => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI

/** stopMatch sends the match's AI heroes away; false when there was none. */
export function stopMatch(): boolean {
  const m = match
  if (!m) return false
  match = undefined
  for (const x of m.members) x.ai?.remove()
  restoreMid()
  return true
}

/** forgetMatch drops it (a new world: the bots are gone). */
export function forgetMatch(): void {
  match = undefined
  restoreMid()
}

function restoreMid(): void {
  if (midBefore !== undefined) startsAtMid.on = midBefore
  midBefore = undefined
}

/** matchFrame counts deaths (and the player's routes stay idle: the player walks themself). */
export function matchFrame(_t: number): void {
  const m = match
  if (!m) return
  for (const x of m.members) {
    const living = aliveMember(x)
    if (living) x.entity = pawnOf(x)?.entity
    if (x.wasAlive && !living) x.deaths++
    x.wasAlive = living
  }
}

/** matchKill credits a kill of a match hero to the match hero (or player) who dealt it. */
export function matchKill(kill: KillEvent): void {
  const m = match
  if (!m) return
  const victim = m.members.find((x) => x.entity === kill.victim)
  if (!victim) return
  const killer = m.members.find((x) => x !== victim && (x.entity === kill.attacker || (kill.attackerPlayer && x.player.slot === kill.attackerPlayer.slot)))
  if (killer && killer.team !== victim.team) killer.kills++
}

/** matchToughness: match heroes and the player take half of each hit (Dota's health, as the rematch). */
function matchToughness(victim: number): number {
  const m = match
  if (!m) return 1
  return m.members.some((x) => pawnOf(x)?.entity === victim) ? 0.5 : 1
}
setMatchToughness(matchToughness)

/** matchReport is the score and each lane. */
export function matchReport(): string {
  const m = match
  if (!m) return 'No match'
  const deaths = (team: number) => m.members.filter((x) => x.team === team).reduce((n, x) => n + x.deaths, 0)
  const who = (x: Member) => `${x.name}${aliveMember(x) ? '' : ' (dead)'}${x.route.running ? ' (home)' : ''} ${x.kills}/${x.deaths}`
  const lanes = laneNames.map((l) => `${l}: ${m.members.filter((x) => x.lane === l && x.team === radiant).map(who).join(', ')} vs ${m.members.filter((x) => x.lane === l && x.team === dire).map(who).join(', ')}`)
  return `Radiant ${deaths(dire)} - ${deaths(radiant)} Dire (${m.joined} of ${m.asked} bots). ${lanes.join(' · ')}`
}

/** matchHeroes are the AI heroes in the match. */
export function matchHeroes(): AiHero[] {
  return match?.members.flatMap((x) => (x.ai ? [x.ai] : [])) ?? []
}

/**
 * matchTest (modlock dev --no-game -- matchtest [west|mid|east]): a stand-in
 * player bot, then /match; how many bots the game takes past it (probes,
 * removed at once); each hero every 10 s: lane, where along it, health, foe,
 * kills and deaths.
 */
export function matchTest(baseHero: string, words: readonly string[] = []): void {
  const stand = addBot({ name: 'StandIn', team: radiant, hero: baseHero })
  if (!stand) return log('[matchtest] stand-in refused')
  after(5, () => {
    log('[matchtest] start:', startMatch(stand, words))
    // The bot limit: more bots until the game refuses (then they leave).
    const probes: Player[] = []
    for (let i = 0; i < 6; i++) {
      const p = addBot({ name: `Probe${i}`, team: i % 2 ? dire : radiant, hero: baseHero })
      if (!p) break
      probes.push(p)
    }
    const total = 1 + (match?.joined ?? 0) + probes.length
    log('[matchtest] bots: stand-in + match', match?.joined, '+ probes', probes.length, '= the game took', total, probes.length === 6 ? '(or more)' : '')
    for (const p of probes) p.removeBot()
  })
  for (let s = 10; s <= 180; s += 10) {
    after(5 + s, () => {
      log('[matchtest]', `${s}s`, matchReport())
      for (const x of match?.members ?? []) {
        const p = pawnOf(x)
        const at = p ? x.route.lane.locate(p.position) : undefined
        const where = p ? `(${Math.round(p.position.x)}, ${Math.round(p.position.y)}, ${Math.round(p.position.z)})` : '-'
        const along = at ? `${Math.round((100 * at.arc) / x.route.lane.length)}% off ${Math.round(at.off)}` : '-'
        log('[matchtest]  ', x.team === radiant ? 'R' : 'D', x.lane, x.ai ? x.ai.describe() : `you hp ${p?.health ?? '-'} at ${where}`, '| lane', along, x.route.running ? 'home' : '', `k/d ${x.kills}/${x.deaths}`)
      }
    })
  }
  after(190, () => {
    log('[matchtest] end', matchReport(), 'ai heroes in play', aiHeroes().length)
    stopMatch()
    log('[matchtest] done')
  })
}
