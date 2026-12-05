// Invoker in Deadlock: wiring only. Heroes live in heroes/, shared systems in
// core/, mobs in mobs/, HUD pieces in hud/.
import {
  addBot,
  after,
  Buttons,
  blockInput,
  clearMap,
  command,
  hideHud,
  log,
  onDamage,
  onDamaged,
  onFrame,
  onInput,
  onKill,
  onPlayerJoin,
  onPlayerLeave,
  onSpawn,
  onStart,
  onWorld,
  type DamageEvent,
  toast,
  type Pawn,
  pawns,
  type Player,
  precache,
  setRespawnDelay,
  show,
  watchInput,
} from 'modlock'
import { apply, arena } from 'modlock/console'

import { aim } from './core/aim'
import { View, defaultView, narrowBy } from './core/camera'
import { dt, now, tickClock } from './core/clock'
import { cooldownRules } from './core/cooldowns'
import { followTab, forgetControl, switchUnit } from './core/control'
import { addTicker, clearTickers, declaredResources, runTickers } from './core/effects'
import { precachedModels, worldLoaded } from './core/resident'
import { PressFilter } from './core/keys'
import { type DotaModelName, dotaModels } from './core/models.gen'
import { Look } from './core/look'
import { add, flat, forward, scale } from './core/math'
import { forgetAll } from './core/status'
import { forgetSpeakers, speak } from './core/voice'
import type { HeroContext, HeroDefinition, HeroInstance } from './heroes/hero'
import { defaultHero, heroById, heroes } from './heroes/index'
import { combos } from './heroes/invoker/invoke'
import { resetTally, tallyReport } from './heroes/spell'
import { spikeScale } from './heroes/invoker/spells/ice_wall'
import { Screen } from './hud/hud'
import {
  type AiMode,
  aiReport,
  clampCount,
  forgetAllUnits,
  noteDeath,
  noteHit,
  runUnits,
  setAiMode,
  spawnUnit,
  unitOf,
} from './mobs/ai'
import { type KindId, kinds } from './mobs/kinds'
import {
  addSpot,
  clearSpots,
  mobTeam,
  noteMobKill,
  resetSpawner,
  runSpawner,
  setWanted,
  spotCount,
  wantedMobs,
} from './mobs/spawner'
import { selfTestFrame, selfTestHero, selfTestWorld } from './test/selftest'
import { itemsTest } from './test/itemstest'
import { rehearse } from './cinema/rehearsal'
import { surveyStage } from './cinema/stage'
import { creepReport, laneCreepsFrame, laneCreepsOn, setLaneCreeps } from './mobs/creeps'
import { aegisHolder, aegisSaves, forgetRoshan, pauseRoshan, roshan, roshanFrame, setRoshanWanted, summonRoshan } from './mobs/roshan'
import { cinemaAnchor, cinemaFrame, cinemaOverlay, CinemaScreen, clipById, clips, type EpicHero, epicClip, fights, filming, groupPhotoClip, type Hooks, type PhotoHero, roshanClip, showcaseClip, startCinema, stopCinema } from './cinema'
import { aimedHero, forgetStandees, holdToPlay, npcHud, onFloor, placeStandees, removeStandees, setPlayedHeroes, setStandees, standeesFrame, talkKeys, talkTo, voiceTest } from './world/npcs'
import { playerStart, type Spot, startsAtMid } from './world/lineup'
import { addHitFilter } from './core/hits'
import { buy, forgetItemEffects, forgetItems, ItemBar, itemButtons, itemCost, itemList, itemsDamaged, itemsInput, sell } from './items'
import { aiDamaged, aiHeroesFrame, aiHeroes, aiIncoming, aiOutgoing, forgetAiHeroes } from './bots/hero'
import { addSquad, clearSquad, forgetSquads, squadHeroes, squadReport } from './bots/enemies'
import { type Film, forgetRematch, rematchFrame, rematchHeroes, rematchReport, rematchToughness, startRematch, stopRematch } from './bots/rematch'
import { forgetMatch, matchFrame, matchKill, matchReport, matchTest, startMatch, stopMatch } from './bots/match'

const playerTeam = 2

/** Seat is one human player's hero. */
interface Seat {
  readonly player: Player
  /** def, look and instance change with /hero <id>. */
  def: HeroDefinition
  look?: Look
  /** view pulls the camera back and up (core/camera.ts, /cam). */
  readonly view: View
  instance: HeroInstance
  hudAt: number
  kills: number
  /** keys turns the host's doubled press events into one press per key press. */
  readonly keys: PressFilter
  /** inputLog echoes every raw input event to the player's chat (/inputlog). */
  inputLog: boolean
  /** alive was the hero's state last frame, to speak its death line once. */
  alive: boolean
  /** spawns counts this hero's spawns: the first gets a greeting, the rest a respawn line. */
  spawns: number
  /** filmHud is the hero instance and pawn the cinema last hid the HUD over (keepHudHidden). */
  filmHud?: { instance: HeroInstance; pawn: number }
  /** awaitsSpawn is set on joining and on death: the next frame alive is a spawn (not a hot reload). */
  awaitsSpawn?: boolean
  /** toMid is the move to mid after a spawn, retried while the hero is in the base (sendToMid). */
  toMid?: { next: number; until: number; tries: number; why: string }
  /** holdTalk is R held on a standing hero: since when, and which (held holdToPlay seconds, the player takes it over). */
  holdTalk?: { since: number; id: string }
  /** arrival is where the next move to mid goes instead of the start: the spot of a hero just taken over. */
  arrival?: Spot
}

const seats = new Map<number, Seat>()
/** lookKey (Item 3) is held to swing the camera around a hero's custom model without turning it. */
const lookKey = Buttons.item3
// Every playable hero stands near the spawn (world/npcs.ts), by its catalogue
// model: the one its look draws, which isn't always named like the hero (Tiny
// is tiny_04).
const catalogueName = (resource: string | undefined) =>
  (Object.keys(dotaModels) as DotaModelName[]).find((n) => dotaModels[n].resource === resource)
// Every hero stands, Invoker too; the one a player is playing steps out of
// the lineup while they play it (setPlayedHeroes, each frame).
setStandees(heroes.flatMap((h) => {
  const model = catalogueName(h.look?.model)
  if (!model) log('[npcs]', h.name, 'has no catalogue model to stand with')
  return model ? [{ id: h.id, name: h.name, model }] : []
}))

const allButtons = heroes.reduce((bits, h) => bits | h.buttons, lookKey | itemButtons)
// talkKeys (R) talk to the standing NPCs; blocked, so the hero doesn't reload.
const watchedButtons = heroes.reduce((bits, h) => bits | h.buttons | (h.watch ?? 0n), allButtons | talkKeys)
/** selfTest runs test/selftest.ts: modlock dev --no-game -- selftest */
let selfTest = false

onStart((args) => {
  selfTest = args.includes('selftest')
  // The headless checks run without the lane creeps at mid (they'd be in every bot's way).
  if (selfTest || args.includes('survey') || args.includes('cinematest') || args.includes('rematchtest') || args.includes('enemiestest') || args.includes('itemstest')) {
    setLaneCreeps(false)
    setRoshanWanted(false)
  }
  // modlock dev --no-game -- survey: log the floors around mid (cinema/stage.ts).
  if (args.includes('survey')) after(3, () => surveyStage())
  // cinematest photo / roshan / epic: only the group photo, the Roshan clip, or the two epic battles (then Roshan).
  if (args.includes('cinematest')) after(3, () => (args.includes('photo') ? photoTest() : cinemaTest(args.includes('roshan') ? 'roshan' : args.includes('epic') ? 'epic' : undefined)))
  // modlock dev --no-game -- rematchtest: a live 2v2 rematch of AI heroes; logs each one every 4 s.
  if (args.includes('rematchtest')) after(3, () => rematchTest(args.includes('roshan')))
  // modlock dev --no-game -- enemiestest: a stand-in player bot, two AI allies and two AI enemies; logs them every 5 s.
  if (args.includes('enemiestest')) after(3, () => enemiesTest())
  // modlock dev --no-game -- matchtest [west|mid|east]: a stand-in bot and /match; the bot limit, each hero every 10 s.
  if (args.includes('matchtest')) after(3, () => matchTest(defaultHero.baseHero, args.filter((a) => ['west', 'mid', 'east'].includes(a))))
  // modlock dev --no-game -- itemstest: a bot uses every Dota item at a brute.
  if (args.includes('itemstest')) after(3, () => itemsTest(after, now))
  // modlock dev --no-game -- creepstest: a bot joins (creeps wait for a living player); report the creeps fighting.
  if (args.includes('creepstest')) {
    after(3, () => log('[creepstest] bot', addBot({ name: 'CreepBot', team: playerTeam, hero: defaultHero.baseHero }) ? 'joined' : 'refused'))
    for (const t of [12, 25]) after(t, () => creepReport(`${t}s`))
  }
  const refused = apply({
    ...arena,
    citadel_allow_duplicate_heroes: true,
    citadel_trooper_spawn_enabled: false,
    citadel_neutral_spawn_enabled: false,
  })
  if (refused.length) log('[invoker] console settings refused:', refused.join(', '))

  const models = heroes.flatMap((h) => (h.look ? [h.look.model] : []))
  precachedModels([...models, ...declaredResources()])
  precache({
    heroes: [...new Set(heroes.flatMap((h) => [h.baseHero, ...h.precacheHeroes]))],
    resources: [...models, ...declaredResources()],
  })
  watchInput(watchedButtons)
  blockInput(allButtons | talkKeys)
})

setRespawnDelay(3)

onWorld((map) => {
  log('[invoker] world', map)
  worldLoaded()
  clearMap()
  forgetAllUnits()
  forgetRoshan()
  forgetAiHeroes()
  forgetSquads()
  forgetMatch()
  forgetRematch()
  forgetItemEffects()
  forgetStandees()
  forgetAll()
  forgetSpeakers()
  clearTickers()
  resetSpawner()
  if (selfTest) selfTestWorld(now())
})

function isHuman(player: Player): boolean {
  const c = player.connection()
  return c !== undefined && !c.bot
}

/** seatOf returns the player's seat, making one the first time a human is seen. */
function seatOf(player: Player): Seat | undefined {
  let seat = seats.get(player.slot)
  if (seat) return seat
  if (!isHuman(player)) return undefined
  // A reload starts the mod fresh; the hero the player picked survives in their handoff state.
  const def = heroById(player.handedOff() ?? '') ?? defaultHero
  const look = def.look ? new Look(player, def.look) : undefined
  seat = {
    player,
    def,
    look,
    view: new View(player),
    instance: def.create(player, look),
    hudAt: 0,
    kills: 0,
    keys: new PressFilter(),
    inputLog: false,
    alive: false,
    spawns: 0,
  }
  seats.set(player.slot, seat)
  // Tab (the scoreboard action) switches to the hero's copies: Meepo's clones, Tempest Double.
  followTab(player)
  return seat
}

function contextFor(seat: Seat, pawn: Pawn): HeroContext {
  return {
    player: seat.player,
    pawn,
    now: now(),
    aim: (range) => {
      const model = seat.look?.modelEntity
      return aim(pawn, range, model !== undefined ? [model] : [])
    },
  }
}

function alive(pawn: Pawn | undefined): pawn is Pawn {
  // Not pawn.hero: a bot's pawn read hero 0 at first while alive.
  return pawn !== undefined && pawn.health > 0
}

onPlayerJoin(({ connection }) => {
  if (connection.bot) return
  const seat = seatOf(connection.player)
  if (!seat) return
  seat.awaitsSpawn = true
  connection.player.seat({ hero: seat.def.baseHero, team: playerTeam })
  connection.player.announce(seat.def.name, `${seat.def.keys ?? ''}   (/help)`)
})

onPlayerLeave(({ connection }) => {
  const seat = seats.get(connection.player.slot)
  if (!seat) return
  stopCinema(connection.player, now(), false)
  seat.instance.dispose()
  seat.look?.detach()
  seat.view.stop()
  forgetControl(connection.player)
  forgetItems(connection.player)
  seats.delete(connection.player.slot)
})

onSpawn((player, pawn) => {
  const seat = seatOf(player)
  if (!seat) return
  // The hero hides the parts of the stock HUD it replaces.
  seat.instance.spawned(contextFor(seat, pawn))
  // A hero showcase changed the stock hero: the new one waits, hidden, where
  // the old one stood, until the camera flies back into it. No greeting.
  if (filming(player)) {
    seat.spawns++
    holdForTake(seat)
    return
  }
  // Its Dota voice: a greeting the first time, a respawn line after a death.
  speak(pawn.entity, seat.def.id, seat.spawns++ === 0 ? 'spawn' : 'respawn', 0.8)
  // The match starts at mid, behind the hero's team (world/lineup.ts), and
  // so does every respawn; a hero just taken over goes to its spot.
  if (startsAtMid.on || seat.arrival) sendToMid(seat, now(), 'onSpawn')
})

/**
 * keepHudHidden hides the whole game HUD again during a take. A hero hides
 * its own parts of it (hideHud with its list, which replaces the cinema's
 * 'all') on its first frame and on a new pawn, and a showcase makes both mid
 * take: the HUD came back during the showcase (2026-12-02).
 */
function keepHudHidden(seat: Seat, pawn: Pawn): void {
  const last = seat.filmHud
  if (last && last.instance === seat.instance && last.pawn === pawn.entity) return
  hideHud(seat.player, ['all'])
  seat.filmHud = { instance: seat.instance, pawn: pawn.entity }
}

/** holdForTake puts the player's hero where it stood when the take began, frozen and hidden. */
function holdForTake(seat: Seat): void {
  const at = cinemaAnchor(seat.player)
  if (at) seat.player.teleport(add(at.position, { x: 0, y: 0, z: 8 }), at.facing)
  seat.player.freeze(true)
  seat.look?.setAlpha(0)
}

/**
 * sendToMid starts the move to mid after a spawn. One teleport 0.3 s after
 * the spawn left the hero in the base, and so did a check that stopped once
 * the hero reached mid (2026-12-01): something put it back afterwards. So
 * for midWindow seconds midFrame teleports the hero again whenever it is
 * back near the base, and logs one `[mid]` line at the end. It starts from
 * onSpawn and also from the frame the hero comes alive, in case onSpawn
 * missed the first spawn.
 */
function sendToMid(seat: Seat, t: number, why: string): void {
  if (seat.toMid && t < seat.toMid.until) return
  seat.toMid = { next: t + 0.3, until: t + midWindow, tries: 0, why }
}

/** midWindow is how long after a spawn the hero is kept from staying in the base. */
const midWindow = 10
/** farFromMid is how far from the start counts as "still in the base" (the base is about 8000 away). */
const farFromMid = 3000

/** midFrame runs a pending move to mid (sendToMid). */
function midFrame(seat: Seat, pawn: Pawn, t: number): void {
  const job = seat.toMid
  if (!job || t < job.next) return
  const p = pawn.position
  if (t > job.until) {
    seat.arrival = undefined
    log('[mid]', job.why, `spawn: ${job.tries} teleports, hero at (${Math.round(p.x)}, ${Math.round(p.y)}, ${Math.round(p.z)})`)
    seat.toMid = undefined
    return
  }
  job.next = t + 0.25
  if (!alive(pawn)) return
  // A hero just taken over goes to its spot in the lineup, once.
  if (seat.arrival) {
    const a = seat.arrival.at
    if ((p.x - a.x) ** 2 + (p.y - a.y) ** 2 < 300 * 300) {
      seat.arrival = undefined
      job.until = t
      return
    }
    job.tries++
    toMid(seat.player, seat.arrival)
    return
  }
  const start = playerStart.at
  const dx = p.x - start.x
  const dy = p.y - start.y
  if (dx * dx + dy * dy < farFromMid * farFromMid) return
  job.tries++
  const ok = toMid(seat.player)
  log('[mid] teleport', job.tries, ok ? '' : 'refused', `from (${Math.round(p.x)}, ${Math.round(p.y)}, ${Math.round(p.z)})`)
}

/**
 * holdFrame takes over the standing hero once R has been held on it
 * holdToPlay seconds; looking away from it lets go.
 */
function holdFrame(seat: Seat, t: number): void {
  const hold = seat.holdTalk
  if (!hold) return
  const h = aimedHero(seat.player)
  if (!h || h.id !== hold.id) {
    seat.holdTalk = undefined
    return
  }
  if (t - hold.since < holdToPlay) return
  seat.holdTalk = undefined
  takeOver(seat, h.id, { at: h.at, yaw: h.yaw })
}

/** toMid moves the player's living hero to its start behind the team at mid (or to spot). */
function toMid(player: Player, spot: Spot = playerStart): boolean {
  const pawn = player.pawn()
  if (!alive(pawn)) return false
  return player.teleport(add(onFloor(spot), { x: 0, y: 0, z: 8 }), { pitch: 0, yaw: spot.yaw, roll: 0 })
}

/**
 * takeOver makes the player the standing hero they held R on: they become
 * that hero in its spot, facing the way it faced, and the hero they were
 * playing returns to its own spot (setPlayedHeroes). A hero with the same
 * stock base is moved there at once; another base respawns the player
 * (switchHero), and the move to mid after the spawn takes them to the spot.
 */
function takeOver(seat: Seat, id: string, spot: Spot): void {
  const def = heroById(id)
  if (!def || def === seat.def) return
  const sameBase = def.baseHero === seat.def.baseHero
  const said = switchHero(seat, def)
  if (!said.startsWith('Now playing')) {
    reply(seat.player, said)
    return
  }
  log('[npcs] took over', def.id)
  setPlayedHeroes([...seats.values()].map((s) => s.def.id))
  if (sameBase && alive(seat.player.pawn())) {
    toMid(seat.player, spot)
    return
  }
  // The new stock hero spawns in the base; the move to mid after that spawn goes here.
  seat.arrival = spot
  seat.toMid = undefined
}

onFrame((frame) => {
  tickClock(frame.timeSeconds)
  const t = now()
  const step = dt()
  runTickers(t, step)
  runUnits(step)
  runSpawner()
  laneCreepsFrame(t)
  roshanFrame(t)
  aiHeroesFrame(t, step)
  rematchFrame(t)
  matchFrame(t)
  if (selfTest) selfTestFrame(t)
  setPlayedHeroes([...seats.values()].map((s) => s.def.id).concat(rematchHeroes(), squadHeroes()))
  for (const { player, pawn } of pawns()) {
    const seat = seatOf(player)
    if (!seat) continue
    seat.look?.frame(pawn, t)
    seat.view.frame(pawn.entity, alive(pawn))
    midFrame(seat, pawn, t)
    cinemaFrame(player, t)
    standeesFrame(player, t)
    const body = pawn.entity
    if (alive(pawn)) {
      if (seat.awaitsSpawn && startsAtMid.on && !filming(player)) sendToMid(seat, t, 'alive')
      seat.awaitsSpawn = false
      seat.alive = true
      seat.instance.frame(contextFor(seat, pawn))
      if (filming(player)) keepHudHidden(seat, pawn)
      else holdFrame(seat, t)
    } else {
      seat.awaitsSpawn = true
      if (seat.alive) {
        seat.alive = false
        speak(body, seat.def.id, 'death', 0.9, 1)
      }
      seat.instance.downed?.(t)
    }
    if (t >= seat.hudAt) {
      seat.hudAt = t + 0.1
      // A cinema take draws its own picture furniture instead of the hero HUD.
      const film = cinemaOverlay(player, t)
      show(
        player,
        film ? CinemaScreen({ o: film }) : Screen({
          hud: seat.instance.hud(player, pawn, t),
          kills: seat.kills,
          note: cooldownRules.off ? 'NO COOLDOWNS  (/cooldowns on)' : undefined,
          items: ItemBar({ player, def: seat.def }),
          ...npcHud(player, t, seat.holdTalk ? (t - seat.holdTalk.since) / holdToPlay : 0),
        }),
      )
    }
  }
})

onInput((player, rawPressed, rawReleased) => {
  const seat = seatOf(player)
  const pawn = player.pawn()
  if (!seat || !alive(pawn)) return
  // The hero's keys do nothing while the cinema films (/cinema off).
  if (filming(player)) return
  const t = now()
  const { pressed, released } = seat.keys.filter(rawPressed, rawReleased, t)
  if (seat.inputLog) {
    const kept = pressed === rawPressed ? '' : ` kept ${pressed.toString(2)}`
    player.chat(`input t=${t.toFixed(3)} down ${rawPressed.toString(2)} up ${rawReleased.toString(2)}${kept}`)
  }
  if (pressed & talkKeys) {
    talkTo(player, t, pressed & talkKeys)
    const h = aimedHero(player)
    seat.holdTalk = h && h.id !== seat.def.id ? { since: t, id: h.id } : undefined
  }
  if (released & talkKeys) seat.holdTalk = undefined
  if (pressed & lookKey) seat.look?.lookAround(true, pawn, now())
  if (released & lookKey) seat.look?.lookAround(false, pawn, now())
  seat.instance.input(contextFor(seat, pawn), pressed, released)
  // Dota items on the item keys the hero leaves free (items/).
  itemsInput(player, seat.def, seat.instance, contextFor(seat, pawn), pressed, (text) => toast(player, text, 1.5))
})

// The mod's own hits (core/hits.ts) pass the same two rules as the game's:
// a rematch hero takes its share, and the Aegis cancels a lethal blow.
addHitFilter((victim, amount) => amount * rematchToughness(victim))
addHitFilter((victim, amount) => (aegisSaves(victim, amount) ? 0 : amount))

onDamage((hit) => {
  // Rematch heroes take a share of each hit (bots/rematch.ts: Dota's health).
  const tough = rematchToughness(hit.victim)
  const r = changeHit(hit)
  if (tough === 1) return r
  return { amount: (r?.amount ?? hit.amount) * tough }
})

function changeHit(hit: DamageEvent): { amount: number } | undefined {
  // The Aegis of the Immortal spends itself on its holder's lethal hit (mobs/roshan.ts).
  if (aegisSaves(hit.victim, hit.amount)) return { amount: 0 }
  // AI heroes' own kits (bots/hero.ts): their shields, their gun hits.
  const aiIn = aiIncoming(hit, now())
  if (aiIn !== undefined) return { amount: aiIn }
  const aiOut = aiOutgoing(hit, now())
  if (aiOut !== undefined) return { amount: aiOut }
  // Hits our heroes take: shields and invulnerability (Phase Shift, Meat Shield).
  for (const seat of seats.values()) {
    const pawn = seat.player.pawn()
    if (!pawn || pawn.entity !== hit.victim || !seat.instance.incoming) continue
    const amount = seat.instance.incoming(hit, contextFor(seat, pawn))
    if (amount !== undefined) return { amount }
  }
  // Only hits our heroes deal with their own gun or melee.
  for (const seat of seats.values()) {
    const pawn = seat.player.pawn()
    if (!pawn || pawn.entity !== hit.attacker || !seat.instance.outgoing) continue
    const amount = seat.instance.outgoing(hit, contextFor(seat, pawn))
    return amount === undefined ? undefined : { amount }
  }
  return undefined
}

onDamaged((hit) => {
  noteHit(hit.attacker)
  const t = now()
  for (const seat of seats.values()) seat.instance.damaged?.(hit, t)
  aiDamaged(hit, t)
  itemsDamaged(hit)
  if (selfTest) selfTestHero()?.damaged?.(hit, t)
})

onKill((kill) => {
  matchKill(kill)
  const unit = unitOf(kill.victim)
  noteDeath(kill.victim)
  // An AI hero down: the player who did it counts the kill.
  if (aiHeroes().some((h) => h.pawn?.entity === kill.victim)) {
    for (const seat of seats.values()) {
      const pawn = seat.player.pawn()
      if ((pawn && pawn.entity === kill.attacker) || kill.attackerPlayer?.slot === seat.player.slot) {
        seat.kills++
        speak(pawn?.entity, seat.def.id, 'kill', 0.6)
      }
    }
    return
  }
  if (selfTest && unit) log('[selftest] killed', unit.kind.id)
  if (!unit || unit.team !== mobTeam) return
  noteMobKill()
  // Credit the kill to whoever's hero (or summon) dealt it.
  for (const seat of seats.values()) {
    const pawn = seat.player.pawn()
    if ((pawn && pawn.entity === kill.attacker) || kill.attackerPlayer?.slot === seat.player.slot) {
      seat.kills++
      speak(pawn?.entity, seat.def.id, 'kill', 0.25)
      break
    }
  }
})

// ---- Commands -------------------------------------------------------------

function reply(player: Player, text: string): void {
  player.chat(text)
}

command('help', (player) => {
  const def = seats.get(player.slot)?.def ?? defaultHero
  reply(player, `${def.name}: ${def.keys ?? ''}  · Tab: switch to your next unit (Meepo's clones, Tempest Double, phantasms)`)
  reply(player, def === defaultHero
    ? '/combos  /invoker refresh|give EEE|cast EEE|gun|orb|orbs [q|w|e|orbit|attach|off]'
    : `/${def.id} refresh|cast <1-5>|attack`)
  reply(player, `/hero <id> (${heroes.map((h) => h.id).join(', ')})  /cinema [hero|epic h1 h2 h3 h4|10|roshan|photo|off]  /photo  /creeps on|off  /roshan [here|off]  /buy <item>  /sell <item>  /items  /rematch [join|off]  /match [west|mid|east|status|off]  /enemies [n|heroes|off]  /allies [n|heroes|off]  /bots [off]  /tab  /dmg [reset]  /cooldowns on|off  /cam <back> <up>|center|narrow|reset|off  /mobs N  /spawn trooper|neutral|gangster|brute`)
  reply(player, '/iscale 0.4  /iyaw 0  /anim <sequence>  /freelook  /look off|on|face|state|parent  /ai hybrid|script|native  /addspawn  /spawns [clear]  /where  /npcs reset  /voicetest (aim at an NPC)   R near a standing hero: talk, hold R: play it')
})

/**
 * switchHero gives the seat another hero: the stock hero changes if its base
 * differs. quiet skips the greeting and the banner (a showcase is playing).
 */
function switchHero(seat: Seat, def: HeroDefinition, quiet = false): string {
  const old = seat.def
  seat.instance.dispose()
  seat.look?.detach()
  seat.def = def
  seat.spawns = 0
  seat.player.handoff(def.id)
  seat.look = def.look ? new Look(seat.player, def.look) : undefined
  seat.instance = def.create(seat.player, seat.look)
  const pawn = seat.player.pawn()
  if (def.baseHero !== old.baseHero || !alive(pawn)) {
    // onSpawn calls spawned() when the new stock hero appears.
    if (seat.player.selectHero(def.baseHero, playerTeam) === undefined) return `Could not give you ${def.baseHero}`
  } else {
    seat.instance.spawned(contextFor(seat, pawn))
    if (quiet) seat.spawns++
    else speak(pawn.entity, def.id, seat.spawns++ === 0 ? 'spawn' : 'respawn', 0.8)
  }
  if (!quiet) seat.player.announce(def.name, '/help for keys')
  return `Now playing ${def.name}`
}

command('tab', (player) => {
  const why = switchUnit(player)
  if (why) reply(player, why)
})

command('hero', (player, args) => {
  const seat = seatOf(player)
  if (!seat) return
  const id = args.trim()
  const def = id ? heroById(id) : undefined
  if (!def) {
    reply(player, `Heroes: ${heroes.map((h) => h.id).join(', ')} (playing ${seat.def.id}). /hero <id> switches.`)
    return
  }
  reply(player, switchHero(seat, def))
})

command('voicetest', (player) => {
  reply(player, voiceTest(player, now()))
})

/**
 * cinemaHooks clear the mod's own set for a take and put it back after: the
 * standing heroes go, the player's hero is frozen and hidden (the camera is
 * elsewhere, but the overhead shot can see the lane), and its HUD returns.
 * becomes is the hero a showcase turns the player into: the switch happens as
 * the camera cuts away, so the new hero is ready when it flies back.
 */
function cinemaHooks(seat: Seat, becomes?: HeroDefinition): Hooks {
  return {
    begin(player) {
      removeStandees(true)
      if (becomes && becomes !== seat.def) {
        const said = switchHero(seat, becomes, true)
        if (!said.startsWith('Now playing')) log('[cinema]', said)
      }
      seat.look?.setAlpha(0)
      player.freeze(true)
    },
    end(player) {
      player.freeze(false)
      seat.filmHud = undefined
      seat.look?.setAlpha(255)
      removeStandees(false)
      seat.instance.refreshHud?.()
    },
  }
}

// /cinema [clip] [here] [seconds]: play a clip (default the first, filmed on
// its own stage, or where you stand with "here"). The camera first flies to
// the clip's first shot and waits there `seconds` (default the clip's, 5 s)
// so recording can start; /cinema off flies back to play.
// /cinema <hero> (earth_spirit, "earth spirit"): that hero's showcase
// (cinema/showcase.ts), after which the player plays that hero.
// /cinema epic <hero> <hero> <hero> <hero>: the four introduced, then a 2v2
// battle on the Patron's plaza (cinema/epic.ts); the first two are Radiant.
// /cinema 10 [heroes]: the same with ten, five a side. Missing heroes are
// picked at random.
// /cinema roshan [heroes]: Invoker and three more Radiant against Roshan in
// his pit under the bridge, two Dire ambushing them (cinema/roshan.ts).
command('cinema', (player, args) => runCinema(player, args))
// /photo and /group photo: the group photo (/cinema photo).
command('photo', (player, args) => runCinema(player, `photo ${args}`))
command('group', (player, args) => runCinema(player, args.trim().toLowerCase().startsWith('photo') ? args : `photo ${args}`))

function runCinema(player: Player, args: string): void {
  const seat = seatOf(player)
  if (!seat) {
    log('[cinema] no seat for slot', player.slot)
    return
  }
  const words = args.trim().toLowerCase().split(/\s+/).filter((w) => w !== '')
  if (words[0] === 'off' || words[0] === 'stop') {
    if (!stopCinema(player, now())) reply(player, 'No cinema is playing')
    return
  }
  // /cinema 10 [heroes...]: ten heroes, five a side, the rest picked at random.
  const ten = words[0] === '10'
  if (ten) words.shift()
  const here = words.includes('here')
  const wait = words.map(Number).find((n) => Number.isFinite(n) && n >= 0 && n <= 120)
  // /cinema photo (or group photo): every hero with a Dota model, posed on the bridge.
  if (words[0] === 'group') words.shift()
  if (words[0] === 'photo') {
    const failed = startPhoto(player, cinemaHooks(seat), wait)
    if (failed) reply(player, failed)
    return
  }
  // /cinema roshan [heroes...]: Invoker and three more against Roshan, two Dire ambushing.
  if (words[0] === 'roshan') {
    const failed = startRoshanFilm(player, cinemaHooks(seat), words.slice(1).filter((w) => w !== 'here' && !Number.isFinite(Number(w))), here, wait)
    if (failed) reply(player, failed)
    return
  }
  if (ten || words[0] === 'epic') {
    const named = words.slice(ten ? 0 : 1).filter((w) => w !== 'here' && !Number.isFinite(Number(w)))
    const picked = epicHeroes(named, ten ? 10 : 4)
    if (typeof picked === 'string') {
      reply(player, picked)
      return
    }
    log('[cinema] epic:', picked.map((h) => h.id).join(', '))
    lastFilm = { kind: 'epic', heroes: picked }
    const failed = startCinema(player, epicClip(picked), cinemaHooks(seat), now(), here, wait)
    if (failed) {
      log('[cinema]', failed)
      reply(player, failed)
    }
    return
  }
  const id = words.filter((w) => w !== 'here' && !Number.isFinite(Number(w))).join(' ') || clips[0].id
  const clip = clipById(id)
  const hero = clip ? undefined : heroById(id)
  const model = hero && catalogueName(hero.look?.model)
  if (!clip && !(hero && model)) {
    const why = hero ? `${hero.name} has no Dota model to film. ` : ''
    reply(player, `${why}No clip or hero "${id}". Clips: ${clips.map((c) => c.id).join(', ')}; heroes: ${heroes.map((h) => h.id).join(', ')}`)
    return
  }
  const failed = clip
    ? startCinema(player, clip, cinemaHooks(seat), now(), here, wait)
    : startCinema(player, showcaseClip({ id: hero!.id, name: hero!.name, model: model! }), cinemaHooks(seat, hero), now())
  if (failed) {
    log('[cinema]', failed)
    reply(player, failed)
  }
}

/** rematchTest (modlock dev --no-game -- rematchtest [roshan]) runs a rematch with no players and logs it. */
function rematchTest(atRoshan: boolean): void {
  resetTally()
  const picked = epicHeroes(atRoshan ? ['invoker', 'pudge', 'juggernaut', 'lion', 'axe', 'sniper'] : ['pudge', 'lion', 'juggernaut', 'sniper'], atRoshan ? 6 : 4)
  if (typeof picked === 'string') return log('[rematchtest]', picked)
  if (atRoshan) setRoshanWanted(true)
  const film: Film = atRoshan ? { kind: 'roshan', invoker: picked[0], others: picked.slice(1) } : { kind: 'epic', heroes: picked }
  log('[rematchtest] start', startRematch(film, now()) ?? 'ok')
  for (let s = 4; s <= 80; s += 4) {
    after(s, () => {
      log('[rematchtest]', `${s}s`, rematchReport())
      for (const h of aiHeroes()) log('[rematchtest]  ', h.describe())
      const r = roshan()
      if (r) log('[rematchtest]   roshan hp', r.npc.read()?.health)
    })
  }
  after(82, () => {
    for (const line of tallyReport()) log('[rematchtest] dmg', line)
    log('[rematchtest] done')
  })
}

function enemiesTest(): void {
  resetTally()
  const stand = addBot({ name: 'StandIn', team: playerTeam, hero: defaultHero.baseHero })
  if (!stand) return log('[enemiestest] bot refused')
  after(6, () => {
    log('[enemiestest] allies:', addSquad('allies', stand, ['2', 'pudge', 'lion']))
    log('[enemiestest] enemies:', addSquad('enemies', stand, ['2', 'axe', 'sniper']))
  })
  for (let s = 11; s <= 61; s += 5) {
    after(s, () => {
      log('[enemiestest]', `${s}s`, squadReport())
      for (const h of aiHeroes()) log('[enemiestest]  ', h.describe(), 'deaths', h.deaths)
    })
  }
  after(63, () => {
    for (const line of tallyReport()) log('[enemiestest] dmg', line)
    log('[enemiestest] removed', clearSquad())
  })
}

/** lastFilm is the last battle the cinema played (/rematch plays it live). */
let lastFilm: Film | undefined

// /rematch [join] [heroes...]: the last cinema battle fought for real by AI
// heroes with their real kits (bots/rematch.ts); join: you play the first
// Radiant hero. Named heroes make a new 2v2 (ten: a 5v5). /rematch off ends it.
command('rematch', (player, args) => {
  const seat = seatOf(player)
  if (!seat) return
  const words = args.trim().toLowerCase().split(/\s+/).filter((w) => w !== '')
  if (words[0] === 'off' || words[0] === 'stop') {
    reply(player, stopRematch('/rematch off') ? 'Rematch over' : 'No rematch')
    return
  }
  if (words[0] === 'status') {
    reply(player, rematchReport())
    return
  }
  const join = words[0] === 'join'
  const named = words.filter((w) => w !== 'join')
  let film = lastFilm
  if (named.length || !film) {
    const picked = epicHeroes(named, named.length > 4 ? 10 : 4)
    if (typeof picked === 'string') {
      reply(player, picked.replaceAll('/cinema epic', '/rematch'))
      return
    }
    film = { kind: 'epic', heroes: picked }
  }
  const why = startRematch(film, now(), join ? { player, takeOver: (id, spot) => joinAs(seat, id, { at: spot.position, yaw: spot.yaw }) } : undefined)
  reply(player, why ?? `Rematch! ${join ? 'You fight as the first Radiant hero. ' : ''}The heroes are joining; the fight starts after a countdown. /rematch off ends it.`)
})

/** joinAs makes the player a hero at a spot (the rematch's first Radiant hero); a reason when it can't. */
function joinAs(seat: Seat, id: string, spot: Spot): string | undefined {
  const def = heroById(id)
  if (!def) return `No hero ${id}`
  if (def !== seat.def) {
    const said = switchHero(seat, def)
    if (!said.startsWith('Now playing')) return said
  }
  if (alive(seat.player.pawn()) && def.baseHero === seat.def.baseHero && toMid(seat.player, spot)) return undefined
  seat.arrival = spot
  seat.toMid = undefined
  return undefined
}

// /buy <item>, /sell <item>, /items [cost on|off]: Dota items on the item
// keys the hero leaves free (items/): Blink Dagger, Black King Bar, Force
// Staff, Eul's Scepter, Shiva's Guard, Scythe of Vyse, Dagon, Refresher Orb.
command('buy', (player, args) => {
  const seat = seatOf(player)
  if (seat) reply(player, buy(player, seat.def, args))
})
command('sell', (player, args) => reply(player, sell(player, args)))
command('items', (player, args) => {
  const word = args.trim().toLowerCase()
  if (word === 'cost on' || word === 'cost off') itemCost.on = word === 'cost on'
  for (const line of itemList()) reply(player, line)
  reply(player, `/buy <item> puts it on a free item key (Z X V). Buying ${itemCost.on ? 'costs souls' : 'is free'} (/items cost on|off).`)
})

// /enemies [n] [heroes...], /allies [n] [heroes...]: AI heroes that fight with
// their real kits and come back when they die (bots/enemies.ts). off: send
// them away; /bots: who is in, /bots off: everyone away.
command('enemies', (player, args) => squadCommand(player, 'enemies', args))
command('allies', (player, args) => squadCommand(player, 'allies', args))
command('bots', (player, args) => {
  if (args.trim() === 'off') {
    const n = clearSquad()
    const r = stopRematch('/bots off')
    const m = stopMatch()
    reply(player, `${n} AI heroes sent away${r ? ', rematch over' : ''}${m ? ', match over' : ''}`)
    return
  }
  reply(player, `${squadReport()} Rematch: ${rematchReport()} Match: ${matchReport()}`)
})

// /match [west|mid|east] [heroes...]: a 6v6 on the three lanes, you and five
// AI allies against six (bots/match.ts). status: the score; off: end it.
command('match', (player, args) => {
  const words = args.trim().toLowerCase().split(/\s+/).filter((w) => w !== '')
  if (words[0] === 'off' || words[0] === 'stop') reply(player, stopMatch() ? 'Match over' : 'No match')
  else if (words[0] === 'status') reply(player, matchReport())
  else reply(player, startMatch(player, words, seatOf(player)?.def.id))
})

function squadCommand(player: Player, side: 'enemies' | 'allies', args: string): void {
  const words = args.trim().toLowerCase().split(/\s+/).filter((w) => w !== '')
  if (words[0] === 'off') {
    reply(player, `${clearSquad(side)} ${side} sent away`)
    return
  }
  reply(player, addSquad(side, player, words))
}

/**
 * startRoshanFilm starts /cinema roshan: Invoker always (he opens on
 * Roshan's Linken's Sphere), then the heroes named, the rest at random,
 * three more Radiant then two Dire. A string is why it couldn't.
 */
function startRoshanFilm(player: Player, hooks: Hooks, named: readonly string[], here = false, wait?: number): string | undefined {
  const invoker = epicHeroes(['invoker'], 1)
  if (typeof invoker === 'string') return invoker
  const others = epicHeroes(named.filter((w) => w !== 'invoker'), 5, ['invoker'])
  if (typeof others === 'string') return others.replace('/cinema epic takes four heroes: the first two are Radiant, the last two Dire', '/cinema roshan takes up to five heroes besides Invoker: three Radiant, then two Dire')
  log('[cinema] roshan: invoker,', others.map((h) => h.id).join(', '))
  lastFilm = { kind: 'roshan', invoker: invoker[0], others }
  // The live Roshan leaves his pit while the film's Roshan is in it.
  const filmHooks: Hooks = {
    ...hooks,
    begin: (p) => (pauseRoshan(true), hooks.begin?.(p)),
    end: (p) => (pauseRoshan(false), hooks.end?.(p)),
  }
  const failed = startCinema(player, roshanClip(invoker[0], others), filmHooks, now(), here, wait)
  if (failed) {
    pauseRoshan(false)
    log('[cinema]', failed)
  }
  return failed
}

/** startPhoto starts the group photo: every hero with a Dota model, posed on the bridge. A string is why it couldn't. */
function startPhoto(player: Player, hooks: Hooks, wait?: number): string | undefined {
  const posed = heroes
    .map((def): PhotoHero | undefined => {
      const model = catalogueName(def.look?.model)
      return model ? { id: def.id, name: def.name, model } : undefined
    })
    .filter((h): h is PhotoHero => h !== undefined)
  log('[cinema] photo:', posed.length, 'heroes')
  const failed = startCinema(player, groupPhotoClip(posed), hooks, now(), false, wait)
  if (failed) log('[cinema]', failed)
  return failed
}

/**
 * epicHeroes reads the heroes named after /cinema epic, by id or name, a name
 * of several words included ("legion commander", "natures prophet"). Fewer
 * than count (four, or ten for /cinema 10) are made up at random, each hero
 * once while there are enough. A string is why it couldn't.
 */
function epicHeroes(words: readonly string[], count = 4, without: readonly string[] = []): EpicHero[] | string {
  const playable = (def: HeroDefinition | undefined): EpicHero | undefined => {
    const model = def && catalogueName(def.look?.model)
    return def && model && fights(def.id) ? { id: def.id, name: def.name, model } : undefined
  }
  const picked: EpicHero[] = []
  const unknown: string[] = []
  for (let i = 0; i < words.length; ) {
    let n = Math.min(3, words.length - i)
    let found: EpicHero | undefined
    for (; n >= 1 && !found; n--) found = playable(heroById(words.slice(i, i + n).join(' ')))
    if (found) {
      picked.push(found)
      i += n + 1
    } else {
      unknown.push(words[i])
      i++
    }
  }
  if (unknown.length) return `No hero "${unknown.join(' ')}" for /cinema epic. Heroes: ${heroes.filter((h) => playable(h)).map((h) => h.id).join(', ')}`
  if (picked.length > count) return count !== 10 ? '/cinema epic takes four heroes: the first two are Radiant, the last two Dire' : '/cinema 10 takes up to ten heroes: the first five are Radiant'
  const pool = heroes.map(playable).filter((h): h is EpicHero => h !== undefined && !without.includes(h.id))
  while (picked.length < count && pool.length) {
    const fresh = pool.filter((h) => !picked.some((p) => p.id === h.id))
    const from = fresh.length ? fresh : pool
    picked.push(from[Math.floor(Math.random() * from.length)])
  }
  return picked.length === count ? picked : 'No heroes with Dota models to film'
}

/**
 * cinemaTest (modlock dev --no-game -- cinematest) plays the first clip on a
 * bot with a 1 s preroll, then /cinema off, logging each beat: a check that
 * the timeline runs with no game open (nothing is drawn).
 */
function cinemaTest(only?: 'roshan' | 'epic'): void {
  const bot = addBot({ name: 'CinemaBot', team: playerTeam, hero: defaultHero.baseHero })
  log('[cinematest] bot', bot ? `slot ${bot.slot}` : 'refused')
  if (!bot) return
  if (only) {
    const hooks: Hooks = { begin: (p) => (removeStandees(true), p.freeze(true)), end: (p) => (p.freeze(false), removeStandees(false)) }
    cinemaTestOnly = only
    after(8, () => (only === 'roshan' ? roshanTest(bot, hooks) : epicTest(bot, hooks)))
    return
  }
  const length = clips[0].beats.reduce((n, b) => n + (Number.isFinite(b.hold) ? b.move.seconds + b.hold : b.move.seconds + 4), 0)
  after(8, () => {
    log('[cinematest] start, clip about', Math.round(length), 's')
    // Bots get no seat: the director runs with plain hooks.
    const hooks: Hooks = { begin: (p) => (removeStandees(true), p.freeze(true)), end: (p) => (p.freeze(false), removeStandees(false)) }
    const failed = startCinema(bot, clips[0], hooks, now(), false, 1)
    if (failed) log('[cinematest]', failed)
    // The frame loop runs takes for seated players only.
    addTicker((t) => {
      cinemaFrame(bot, t)
      return filming(bot)
    })
    after(clips[0].preroll.move.seconds + 1 + length, () => {
      log('[cinematest] off; filming', filming(bot))
      stopCinema(bot, now())
      after(clips[0].leave.seconds + 1, () => {
        log('[cinematest] done; filming', filming(bot))
        showcaseTest(bot, hooks)
      })
    })
  })
}

/**
 * photoTest (modlock dev --no-game -- cinematest photo) films the group photo
 * on a bot for 14 s, then /cinema off: the log shows every hero's mark and
 * the poses each can strike.
 */
function photoTest(): void {
  const bot = addBot({ name: 'CinemaBot', team: playerTeam, hero: defaultHero.baseHero })
  if (!bot) return log('[cinematest] bot refused')
  after(8, () => {
    const hooks: Hooks = { begin: (p) => (removeStandees(true), p.freeze(true)), end: (p) => (p.freeze(false), removeStandees(false)) }
    startPhoto(bot, hooks, 1)
    addTicker((t) => {
      cinemaFrame(bot, t)
      return filming(bot)
    })
    after(14, () => {
      stopCinema(bot, now())
      after(4, () => log('[cinematest] done; filming', filming(bot)))
    })
  })
}

/**
 * showcaseTest plays Earth Spirit's showcase on the bot, which must end by
 * itself. A bot can't change hero, so the switch isn't tested here.
 */
function showcaseTest(bot: Player, hooks: Hooks): void {
  const def = heroById('earth_spirit')
  const model = def && catalogueName(def.look?.model)
  if (!def || !model) return log('[cinematest] no earth_spirit to showcase')
  const clip = showcaseClip({ id: def.id, name: def.name, model })
  const length = clip.beats.reduce((n, b) => n + b.move.seconds + b.hold, 0)
  log('[cinematest] showcase', def.id, 'about', Math.round(length), 's, then', clip.leave.seconds, 's back')
  const failed = startCinema(bot, clip, hooks, now())
  if (failed) return log('[cinematest]', failed)
  const t0 = now()
  addTicker((t) => {
    cinemaFrame(bot, t)
    if (!filming(bot)) {
      log('[cinematest] showcase ended by itself after', (t - t0).toFixed(1), 's')
      after(1, () => epicTest(bot, hooks))
    }
    return filming(bot)
  })
}

/**
 * epicTest plays /cinema epic on the bot with four heroes (1 s preroll),
 * then /cinema 10 with ten random ones; each must end by itself. Then it
 * rehearses every hero's battle moves (cinema/rehearsal.ts) and logs the result.
 */
function epicTest(bot: Player, hooks: Hooks, count: 4 | 10 = 4): void {
  const picked = epicHeroes(count === 4 ? ['lion', 'pudge', 'legion', 'commander', 'invoker'] : [], count)
  if (typeof picked === 'string') return log('[cinematest] epic:', picked)
  const clip = epicClip(picked)
  const length = clip.beats.reduce((n, b) => n + b.move.seconds + b.hold, 0)
  log('[cinematest] epic', picked.map((h) => h.id).join(' '), 'about', Math.round(length), 's')
  const failed = startCinema(bot, clip, hooks, now(), false, 1)
  if (failed) return log('[cinematest]', failed)
  const t0 = now()
  addTicker((t) => {
    cinemaFrame(bot, t)
    if (filming(bot)) return true
    log('[cinematest] epic', count, 'ended by itself after', (t - t0).toFixed(1), 's')
    // Then the 5v5 (/cinema 10), then every hero's moves.
    if (count === 4) {
      after(1, () => epicTest(bot, hooks, 10))
      return false
    }
    after(1, () => roshanTest(bot, hooks))
    return false
  })
}

/** cinemaTestOnly: cinematest roshan|epic plays just those films and skips the rehearsal. */
let cinemaTestOnly: 'roshan' | 'epic' | undefined

/** roshanTest plays /cinema roshan on the bot (it must end by itself), then rehearses every hero's moves. */
function roshanTest(bot: Player, hooks: Hooks): void {
  const t0 = now()
  const failed = startRoshanFilm(bot, hooks, [], false, 1)
  if (failed) return log('[cinematest] roshan:', failed)
  addTicker((t) => {
    cinemaFrame(bot, t)
    if (filming(bot)) return true
    log('[cinematest] roshan ended by itself after', (t - t0).toFixed(1), 's')
    if (cinemaTestOnly) {
      log('[cinematest] all done')
      return false
    }
    const pawn = bot.pawn()
    const at = pawn ? { x: pawn.position.x - 2000, y: pawn.position.y, z: pawn.position.z } : { x: -2200, y: -1500, z: 376 }
    after(1, () => rehearse(at, 90, (id) => catalogueName(heroById(id)?.look?.model), () => log('[cinematest] all done')))
    return false
  })
}

command('npcs', (player, args) => {
  const reset = args.trim() === 'reset'
  removeStandees(!reset)
  const pawn = player.pawn()
  if (reset && alive(pawn)) placeStandees(player, 0)
  reply(player, args.trim() === 'reset' ? 'NPCs placed around you' : 'NPCs removed (/npcs reset places them around you)')
})

command('dmg', (player, args) => {
  if (args.trim() === 'reset') {
    resetTally()
    reply(player, 'Damage tally reset')
    return
  }
  const lines = tallyReport()
  if (lines.length === 0) reply(player, 'No spell damage since the last /dmg reset')
  for (const line of lines) reply(player, line)
})

command('combos', (player) => {
  for (const [combo, spell] of combos) reply(player, `${combo}  ${spell.name}: ${spell.short}`)
})

// /<hero id> <args> goes to that hero's own debug commands (/invoker give EEE).
for (const h of heroes) {
  command(h.id, (player, args) => {
    const seat = seatOf(player)
    const pawn = player.pawn()
    if (!seat || !alive(pawn) || !seat.instance.command) return
    if (seat.def.id !== h.id) return reply(player, `You are playing ${seat.def.name} (/hero ${h.id} switches)`)
    const answer = seat.instance.command(contextFor(seat, pawn), args)
    if (answer) reply(player, answer)
  })
}

command('cooldowns', (player, args) => {
  const want = args.trim().toLowerCase()
  if (want === 'on') cooldownRules.off = false
  else if (want === 'off') cooldownRules.off = true
  else cooldownRules.off = !cooldownRules.off
  // Start fresh either way, so nothing is left mid-cooldown.
  for (const seat of seats.values()) {
    const pawn = seat.player.pawn()
    if (alive(pawn)) seat.instance.command?.(contextFor(seat, pawn), 'refresh')
  }
  reply(player, cooldownRules.off ? 'Cooldowns off: spam away' : 'Cooldowns on')
})

command('refresh', (player) => {
  const seat = seatOf(player)
  const pawn = player.pawn()
  if (seat && alive(pawn)) seat.instance.command?.(contextFor(seat, pawn), 'refresh')
  reply(player, 'Cooldowns reset')
})

command('iscale', (player, args) => {
  const seat = seatOf(player)
  const n = Number(args)
  if (!seat?.look || !(n > 0.05 && n < 3)) {
    reply(player, `Usage: /iscale 0.4 (now ${seat?.look?.options.scale})`)
    return
  }
  seat.look.options = { ...seat.look.options, scale: n }
  spikeScale.value = 0.2 * (n / 0.4)
  const pawn = player.pawn()
  if (alive(pawn)) seat.look.attach(pawn, now())
  reply(player, `Model scale ${n}`)
})

command('iyaw', (player, args) => {
  const seat = seatOf(player)
  const n = Number(args)
  if (!seat?.look || args.trim() === '' || !Number.isFinite(n)) {
    reply(player, `Usage: /iyaw 90 (now ${seat?.look?.options.yaw})`)
    return
  }
  seat.look.options = { ...seat.look.options, yaw: n }
  const pawn = player.pawn()
  if (alive(pawn)) seat.look.attach(pawn, now())
  reply(player, `Model yaw ${n}`)
})

command('cam', (player, args) => {
  const seat = seatOf(player)
  if (!seat) return
  const words = args.trim().split(/\s+/).filter((w) => w !== '')
  const [back, up] = words.map(Number)
  const now = seat.view.offset
  if (words[0] === 'off') seat.view.set({ distance: 0, height: 0 })
  else if (words[0] === 'reset') seat.view.set({ ...defaultView })
  else if (words[0] === 'center' || words[0] === 'centre') seat.view.set({ ...now, center: !now.center })
  else if (words[0] === 'narrow') seat.view.set({ ...now, narrow: !now.narrow })
  else if (words.length === 2 && Number.isFinite(back) && Number.isFinite(up) && Math.abs(back) <= 600 && Math.abs(up) <= 300) {
    seat.view.set({ ...now, distance: back, height: up })
  } else {
    reply(player, `Usage: /cam <back> <up> (now ${now.distance} ${now.height}), /cam center, /cam narrow (toggles), /cam reset (${defaultView.distance} ${defaultView.height}), /cam off`)
    return
  }
  const { distance, height, center, narrow } = seat.view.offset
  const extras = [center ? 'hero centred' : '', narrow ? `field of view -${narrowBy}` : ''].filter((x) => x !== '').join(', ')
  reply(player, `Camera: ${distance} further back, ${height} higher than Deadlock's${extras ? `; ${extras}` : ''}`)
})

command('inputlog', (player) => {
  const seat = seatOf(player)
  if (!seat) return
  seat.inputLog = !seat.inputLog
  reply(player, `Input log ${seat.inputLog ? 'on: each key event shows here as bits' : 'off'}`)
})

command('freelook', (player) => {
  const seat = seatOf(player)
  const pawn = player.pawn()
  if (!seat?.look || !alive(pawn)) return
  seat.look.lookAround(!seat.look.lookingAround, pawn, now())
  reply(player, seat.look.lookingAround ? 'Look around: on (camera turns, Invoker stays)' : 'Look around: off')
})

command('anim', (player, args) => {
  const seat = seatOf(player)
  if (!seat?.look || !args.trim()) {
    reply(player, 'Usage: /anim cold_snap')
    return
  }
  seat.look.play(args.trim(), 2, now())
})

command('look', (player, args) => {
  const seat = seatOf(player)
  const pawn = player.pawn()
  if (!seat?.look || !alive(pawn)) return
  switch (args.trim()) {
    case 'off':
      seat.look.disable()
      reply(player, 'Stock hero shown (/look on to bring Invoker back)')
      return
    case 'parent':
      seat.look.parent = !seat.look.parent
      seat.look.attach(pawn, now())
      reply(player, `Model parented to hero: ${seat.look.parent}`)
      return
    case 'face':
      seat.look.faceMove = !seat.look.faceMove
      reply(player, seat.look.faceMove ? 'Invoker faces where he runs' : 'Invoker always faces the aim')
      return
    case 'state':
      seat.look.useStateHide = !seat.look.useStateHide
      seat.look.attach(pawn, now())
      reply(player, `Also hide via DO_NOT_DRAW_MODEL: ${seat.look.useStateHide}`)
      return
    default:
      seat.look.enable()
      seat.look.attach(pawn, now())
      reply(player, seat.look.attached ? 'Invoker model attached' : 'Model failed: is the addon mounted? (see server log)')
  }
})

command('mobs', (player, args) => {
  const n = clampCount(Number(args))
  if (args.trim() === '' || Number.isNaN(n)) {
    reply(player, `Usage: /mobs 10 (now ${wantedMobs()})`)
    return
  }
  setWanted(n)
  reply(player, n === 0 ? 'Mob spawning off' : `Keeping ${n} mobs around`)
})

command('spawn', (player, args) => {
  const pawn = player.pawn()
  const id = (args.trim() || 'trooper') as KindId
  const kind = kinds[id]
  if (!alive(pawn) || !kind || id === 'forgeSpirit') {
    reply(player, 'Usage: /spawn trooper|neutral|gangster|brute')
    return
  }
  const dir = flat(forward(pawn.cameraAngles))
  const at = add(pawn.position, scale(dir, 500))
  const made = spawnUnit(kind, mobTeam, at, { yaw: pawn.eyeAngles.yaw + 180 })
  reply(player, made ? `Spawned ${id}` : `spawnNpc refused ${id}`)
})

command('ai', (player, args) => {
  const m = args.trim()
  if (m === 'script' || m === 'native' || m === 'hybrid') setAiMode(m as AiMode)
  reply(player, aiReport())
})

command('addspawn', (player) => {
  const pawn = player.pawn()
  if (!alive(pawn)) return
  reply(player, `Spawn point ${addSpot(pawn.position)} saved`)
})

command('spawns', (player, args) => {
  if (args.trim() === 'clear') clearSpots()
  reply(player, `${spotCount()} saved spawn points` + (spotCount() === 0 ? ' (mobs use a ring around you)' : ''))
})

// /roshan [on|off|here]: Roshan in the Mid Boss pit under the bridge (mobs/roshan.ts),
// on by default; here puts him in front of you. He drops the Aegis.
command('roshan', (player, args) => {
  const word = args.trim().toLowerCase()
  if (word === 'off') {
    setRoshanWanted(false)
    reply(player, 'Roshan is gone (/roshan brings him back)')
    return
  }
  setRoshanWanted(true)
  const pawn = player.pawn()
  const at = word === 'here' && alive(pawn) ? add(pawn.position, scale(flat(forward(pawn.eyeAngles)), 500)) : undefined
  const why = word === '' && roshan() ? undefined : summonRoshan(at)
  const holder = aegisHolder()
  reply(player, why ?? `Roshan ${at ? 'stands before you' : 'waits in the Mid Boss pit under the bridge'}${holder !== undefined ? ' (the Aegis is held)' : ''}. /roshan off sends him away.`)
})

// /creeps on|off: the Dota lane creeps fighting at mid (mobs/creeps.ts), on by default.
command('creeps', (player, args) => {
  const word = args.trim()
  if (word === 'on' || word === 'off') setLaneCreeps(word === 'on')
  reply(player, `Lane creeps at mid: ${laneCreepsOn() ? 'on' : 'off'} (/creeps on|off)`)
})

command('mid', (player, args) => {
  const word = args.trim()
  if (word === 'off' || word === 'on') startsAtMid.on = word === 'on'
  else if (word === '') toMid(player)
  reply(player, `Start at mid: ${startsAtMid.on ? 'on' : 'off (you spawn in the base)'}. /mid takes you there, /mid on|off`)
})

command('where', (player) => {
  const pawn = player.pawn()
  if (!pawn) return
  const p = pawn.position
  reply(player, `x ${p.x.toFixed(0)} y ${p.y.toFixed(0)} z ${p.z.toFixed(0)} yaw ${pawn.eyeAngles.yaw.toFixed(0)}`)
})

