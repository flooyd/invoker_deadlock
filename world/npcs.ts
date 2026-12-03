// Standing NPCs: every playable Dota hero stands at mid in two teams of five
// facing each other, like a Dota match (world/lineup.ts), looping its idle.
// Without a lineup spot they stand in a fan in front of the player. They are props (no health, no AI), the first step
// toward NPCs that talk, give quests or fight.
//
// main.ts hands over the hero list (setStandees), so a new hero stands here
// as soon as it is registered and its model is built. New models need modlock
// dev restarted, since precache only runs at start.
//
// Placement doesn't wait for a spawn event: main.ts calls standeesFrame each
// frame with a living player, and they are placed whenever none stand. That
// covers the first load, a hot reload (which removes the mod's objects) and a
// new world; waiting for onSpawn left them missing until the player died.
// They still wait a moment after the pawn appears: on the very first spawn
// its facing (and possibly its position) isn't settled, and NPCs placed right
// away landed out of sight. The group is turned to the first direction where
// every NPC has a floor near the player's height and a clear line of sight
// from the player's eyes.
//
// Walk up to one, aim at it and press R (reload, unused by the mod) and it
// says one of its Dota spawn lines (core/voice.gen.ts, built by
// scripts/voice.mjs), with the caption on the HUD (npcHud). Puck opens with "What is
// this, a game of some sort?". Hold R on it (holdToPlay seconds) and the
// player takes that hero over (main.ts takeOver): they stand in its spot as
// it, and the hero they were playing returns to its own spot.
//
// A hero someone is playing never stands as well (setPlayedHeroes): its
// standee steps out of the lineup while it is played and comes back when
// the player picks another hero, so the player and their own hero are never
// both there.
import { after, Buttons, emitSound, Layers, log, type Player, trace, type Vector } from 'modlock'

import { aim, floorAt } from '../core/aim'
import { lineupSpots, type Spot } from './lineup'
import { add, forward, rotateFlat, scale, sub, yawOf } from '../core/math'
import { dotaModels, type DotaModelName } from '../core/models.gen'
import { dotaPuppet, Puppet, type PuppetOptions } from '../core/puppet'
import { greetings, type VoiceLine } from '../core/voice.gen'

interface Standee {
  /** id is the hero id, which keys its voice lines. */
  readonly id: string
  readonly name: string
  readonly look: PuppetOptions
  /** ahead and side place it from the player: units forward and to the right of their facing. */
  readonly ahead: number
  readonly side: number
  /** fixed is its place in the mid lineup, when it has one. */
  readonly fixed?: Spot
}

/**
 * The heroes stand in a fan in front of the player: spread degrees wide, at
 * least radius away, and gap apart. More heroes push the fan further out
 * rather than squeezing them together (Tiny, the biggest, went missing from a
 * crowded one).
 */
const radius = 520
const spread = 130
const gap = 160

let standees: readonly Standee[] = []

/** setStandees makes these heroes (catalogue model names) the ones that stand, in a fan. */
export function setStandees(list: readonly { id: string; name: string; model: string }[]): void {
  const ok = list.filter((h): h is { id: string; name: string; model: DotaModelName } => h.model in dotaModels)
  const far = Math.max(radius, (gap * Math.max(0, ok.length - 1)) / ((spread * Math.PI) / 180))
  const spots = lineupSpots(ok.map((h) => h.id))
  standees = ok.map((h, i) => {
    const angle = ok.length > 1 ? -spread / 2 + (spread * i) / (ok.length - 1) : 0
    const dir = rotateFlat({ x: 1, y: 0, z: 0 }, angle)
    return { id: h.id, name: h.name, look: dotaPuppet(h.model), ahead: dir.x * far, side: -dir.y * far, fixed: spots.get(h.id) }
  })
}

/** settle is how long after the spawn to place them. */
const settle = 1.5
/** turns are the group rotations tried, in order, until every NPC has a visible floor. */
const turns = [0, 30, -30, 60, -60, 90, -90, 135, -135, 180]

interface Placed {
  readonly puppet: Puppet
  readonly standee: Standee
  readonly at: Vector
  readonly yaw: number
  /** said counts its greetings (the first may be a set line); last is the previous line, not repeated. */
  said: number
  last?: VoiceLine
}

let placed: Placed[] = []

/**
 * talkKeys start a line: reload (R). Deadlock's interact key (E) runs
 * citadel_hideout_use, not the use button, and never arrives outside the
 * hideout. main.ts blocks R, so the hero doesn't try to reload (a click).
 */
export const talkKeys = Buttons.reload
/** talkRange is how close the player stands; talkMiss how far the crosshair ray may pass from the NPC's middle. */
const talkRange = 400
const talkMiss = 70
/** talkGap keeps one line from starting over another. */
const talkGap = 3
/** firstLines are lines a hero always opens with. */
const firstLines: Readonly<Record<string, string>> = { puck: 'Dota.VO.puck.puck_spawn_05' }
/**
 * captions are, per player slot, the subtitle the HUD shows (npcHud) and
 * until when. Never chat: Deadlock clicks for every chat line, which played
 * before each voice line and whenever the old chat hint fired.
 */
const captions = new Map<number, { text: string; until: number }>()
/** talkingUntil keeps two lines from playing over each other. */
let talkingUntil = 0
/** state: idle (place soon), waiting (timer running), done, off (/npcs removed them). */
let state: 'idle' | 'waiting' | 'done' | 'off' = 'idle'
/** aliveSince is when the player's pawn was first seen alive (placement waits settle after). */
let aliveSince = -1

/** standeesFrame places the NPCs once a living player has settled, whenever none stand. */
export function standeesFrame(player: Player, now: number): void {
  if (state !== 'idle') return
  const pawn = player.pawn()
  if (!pawn || pawn.health <= 0) {
    aliveSince = -1
    return
  }
  if (aliveSince < 0) aliveSince = now
  if (now - aliveSince >= settle) placeStandees(player, 0)
}
let generation = 0

/** placeStandees puts the NPCs around player shortly after they spawn, once per world. */
export function placeStandees(player: Player, delay = settle): void {
  if (state !== 'idle' || standing().length === 0) return
  state = 'waiting'
  const gen = generation
  after(delay, () => {
    if (gen !== generation) return // the world changed or they were reset meanwhile
    const pawn = player.pawn()
    if (!pawn || pawn.health <= 0) {
      state = 'idle' // try again at the next spawn
      return
    }
    state = 'done'
    place(pawn.position, pawn.eyePosition, pawn.eyeAngles.yaw, pawn.entity)
  })
}

/**
 * onFloor drops a lineup spot onto the floor, stepping toward mid (the way
 * it faces) when the spot is inside something or has no floor near it.
 */
export function onFloor(spot: Spot): Vector {
  const step = forward({ pitch: 0, yaw: spot.yaw, roll: 0 })
  for (let k = 0; k < 8; k++) {
    const floor = floorAt(add(spot.at, scale(step, 100 * k)), 300, 900)
    if (floor) return floor
  }
  return spot.at
}

/** placeLineup stands every hero at its lineup spot, facing the other team. */
function placeLineup(): void {
  const shown = standing()
  const spots = shown.map((s) => onFloor(s.fixed!))
  shown.forEach((s, i) => stand(s, spots[i], s.fixed!.yaw))
  const where = shown.map((s, i) => `${s.id} (${Math.round(spots[i].x)}, ${Math.round(spots[i].y)}, ${Math.round(spots[i].z)})`).join(' ')
  log('[npcs] placed', placed.length, 'of', shown.length, `in the mid lineup: ${where}`)
}

/** stand puts one standee at a spot, facing yaw. */
function stand(s: Standee, at: Vector, yaw: number): void {
  const p = Puppet.stand(s.look, at, { pitch: 0, yaw, roll: 0 })
  if (p) placed.push({ puppet: p, standee: s, at, yaw, said: 0 })
  else log('[npcs]', s.name, 'did not spawn')
}

/** played are the heroes players are playing now: their standees don't stand. */
let played = new Set<string>()

/** standing are the standees that should stand: every hero no one is playing. */
function standing(): readonly Standee[] {
  return standees.filter((s) => !played.has(s.id))
}

/**
 * setPlayedHeroes tells the lineup which heroes players are playing (main.ts,
 * every frame). A newly played hero's standee leaves; a hero no longer played
 * returns to its own spot.
 */
export function setPlayedHeroes(ids: readonly string[]): void {
  if (ids.length === played.size && ids.every((id) => played.has(id))) return
  played = new Set(ids)
  if (state !== 'done') return
  for (const p of placed) if (played.has(p.standee.id)) p.puppet.remove()
  placed = placed.filter((p) => !played.has(p.standee.id))
  for (const s of standing()) {
    if (placed.some((p) => p.standee === s)) continue
    // Only lineup spots are known ahead; a fan is laid out again whole.
    if (!s.fixed) return removeStandees(false)
    stand(s, onFloor(s.fixed), s.fixed.yaw)
    log('[npcs]', s.name, 'back at its spot')
  }
}

function place(origin: Vector, eye: Vector, yaw: number, self: number): void {
  const shown = standing()
  if (shown.length > 0 && shown.every((s) => s.fixed)) return placeLineup()
  let spots: Vector[] | undefined
  let used = 0
  for (const turn of turns) {
    spots = spotsFacing(origin, eye, yaw + turn, self)
    if (spots) {
      used = turn
      break
    }
  }
  if (!spots) {
    // Nowhere fully open: stand them close in front, wherever the floor is.
    used = 0
    spots = shown.map((s) => {
      const p = offset(origin, yaw, s.ahead * 0.5, s.side * 0.5)
      return floorAt(p, 200, 400) ?? origin
    })
  }
  shown.forEach((s, i) => stand(s, spots![i], yawOf(sub(origin, spots![i]))))
  const where = spots.map((p) => `(${Math.round(p.x)}, ${Math.round(p.y)}, ${Math.round(p.z)})`).join(' ')
  log('[npcs] placed', placed.length, 'of', shown.length, `around (${Math.round(origin.x)}, ${Math.round(origin.y)}, ${Math.round(origin.z)}) yaw ${Math.round(yaw)}${used ? ` turned ${used}` : ''}: ${where}`)
}

function offset(origin: Vector, yaw: number, ahead: number, side: number): Vector {
  const dir = forward({ pitch: 0, yaw, roll: 0 })
  return add(add(origin, scale(dir, ahead)), scale(rotateFlat(dir, -90), side))
}

/** spotsFacing returns a spot per NPC along yaw, or undefined if any is hidden or off the floor. */
function spotsFacing(origin: Vector, eye: Vector, yaw: number, self: number): Vector[] | undefined {
  const out: Vector[] = []
  for (const s of standing()) {
    const floor = floorAt(offset(origin, yaw, s.ahead, s.side), 120, 300)
    if (!floor || Math.abs(floor.z - origin.z) > 120) return undefined
    const wall = trace({ start: eye, end: { ...floor, z: floor.z + 60 }, layers: Layers.staticLevel, ignore: [self] })
    if (wall && !wall.startSolid) return undefined
    out.push(floor)
  }
  return out
}

/** removeStandees takes them away; off keeps them away until /npcs reset. */
export function removeStandees(off = false): void {
  for (const p of placed) p.puppet.remove()
  placed = []
  state = off ? 'off' : 'idle'
  aliveSince = -1
  generation++
}

/** forgetStandees drops them without touching entities (the world already went away). */
export function forgetStandees(): void {
  placed = []
  if (state !== 'off') state = 'idle'
  aliveSince = -1
  generation++
}

/** holdToPlay is how long R is held on a standing hero to take it over. */
export const holdToPlay = 1

/** aimedHero is the standing hero the player aims at up close: its id, name and spot. */
export function aimedHero(player: Player): { id: string; name: string; at: Vector; yaw: number } | undefined {
  const n = state === 'done' ? aimedAt(player) : undefined
  return n ? { id: n.standee.id, name: n.standee.name, at: n.at, yaw: n.yaw } : undefined
}

/** aimedAt is the NPC within talkRange whose middle the player's crosshair passes nearest. */
function aimedAt(player: Player): Placed | undefined {
  const pawn = player.pawn()
  if (!pawn || pawn.health <= 0) return undefined
  const { origin, dir } = aim(pawn, 1)
  let found: Placed | undefined
  let best = talkMiss
  for (const n of placed) {
    const dx = n.at.x - pawn.position.x
    const dy = n.at.y - pawn.position.y
    if (dx * dx + dy * dy > talkRange * talkRange || Math.abs(n.at.z - pawn.position.z) > 200) continue
    // The NPC's middle, about chest height on a Dota model.
    const to = { x: n.at.x - origin.x, y: n.at.y - origin.y, z: n.at.z + 70 - origin.z }
    const along = to.x * dir.x + to.y * dir.y + to.z * dir.z
    if (along <= 0) continue
    const miss = Math.sqrt(Math.max(0, to.x * to.x + to.y * to.y + to.z * to.z - along * along))
    if (miss < best) {
      best = miss
      found = n
    }
  }
  return found
}

/** nearest is the standing NPC nearest position within range. */
function nearest(position: Vector, range: number): Placed | undefined {
  let found: Placed | undefined
  let best = range * range
  for (const n of placed) {
    const d = (n.at.x - position.x) ** 2 + (n.at.y - position.y) ** 2
    if (d < best) {
      best = d
      found = n
    }
  }
  return found
}

/**
 * npcHud is what the HUD shows for the standing NPCs: the prompt while the
 * player aims at one up close, and the subtitle of the last line.
 */
export function npcHud(player: Player, now: number, holding = 0): { prompt?: string; caption?: string } {
  const n = state === 'done' ? aimedAt(player) : undefined
  const c = captions.get(player.slot)
  const filled = Math.round(Math.min(1, holding) * 10)
  return {
    prompt: !n ? undefined
      : holding > 0 ? `Becoming ${n.standee.name}  ${'■'.repeat(filled)}${'□'.repeat(10 - filled)}`
      : `[R] Talk to ${n.standee.name}   ·   hold [R] to play ${n.standee.name}`,
    caption: c && now < c.until ? c.text : undefined,
  }
}

function caption(player: Player, text: string, now: number, seconds = 4): void {
  captions.set(player.slot, { text, until: now + seconds })
}

/**
 * voiceTest plays four versions of a line on the NPC the player aims at, 4 s
 * apart, with the number as the subtitle, to tell why a line is silent:
 * 1 Deadlock's own voice line (hero voice), 2 ours as hero voice (the one R
 * plays), 3 ours as world voice, 4 ours as 2D voice on the player.
 */
export function voiceTest(player: Player, now: number): string {
  const pawn = player.pawn()
  const n = aimedAt(player) ?? (pawn ? nearest(pawn.position, 1000) : undefined)
  const entity = n?.puppet.entity
  if (!n || entity === undefined || !pawn) {
    log('[npcs] voicetest: no NPC within 1000')
    return 'Walk up to a standing NPC first'
  }
  const steps: [string, number, string][] = [
    ['Deadlock voice (an Abrams line)', entity, 'atlas_ally_artist_killed_in_lane_01_hero_3d'],
    ['Puck, hero voice (what R plays)', entity, 'Dota.VO.puck.puck_spawn_05'],
    ['Puck, world voice (quieter, before)', entity, 'Dota.VO.puck.puck_spawn_05.world'],
    ['Puck, 2D on you', pawn.entity, 'Dota.VO.puck.puck_spawn_05.2d'],
  ]
  steps.forEach(([label, on, event], i) =>
    after(i * 4, () => {
      const id = emitSound(on, event)
      caption(player, `voicetest ${i + 1}/${steps.length}: ${label}`, now + i * 4)
      log('[npcs] voicetest', i + 1, event, 'on', on, '->', String(id))
    }),
  )
  return 'Voice test: 4 sounds, 4 s apart; note which ones are voices'
}

/**
 * talkTo has the NPC the player aims at, up close, say a line. It returns
 * whether one was aimed at. button names the key, for the log (which one
 * arrives tells whether Deadlock sends E as the use button).
 */
export function talkTo(player: Player, now: number, button: bigint): boolean {
  const n = aimedAt(player)
  if (!n) return false
  if (now < talkingUntil) return true
  const line = pickLine(n)
  const entity = n.puppet.entity
  if (!line || entity === undefined) return true
  emitSound(entity, line.event)
  caption(player, `${n.standee.name}: ${line.text}`, now)
  log('[npcs]', n.standee.name, 'says', line.event, 'on button', button.toString(2))
  n.said++
  n.last = line
  talkingUntil = now + talkGap
  return true
}

function pickLine(n: Placed): VoiceLine | undefined {
  const lines = greetings[n.standee.id] ?? []
  const first = firstLines[n.standee.id]
  if (n.said === 0 && first) {
    const set = lines.find((l) => l.event === first)
    if (set) return set
  }
  const pool = lines.length > 1 ? lines.filter((l) => l !== n.last) : lines
  return pool[Math.floor(Math.random() * pool.length)]
}
