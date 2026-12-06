// A self-test for a server with nobody connected:
//   modlock dev --no-game -- selftest
// A bot plays Invoker: the custom model is attached, each mob kind spawns in
// front of it, and every spell is cast in turn. Then a fresh brute is put in
// Chaos Meteor's path to check the rolling rock and the burning trail both
// hurt. Every hero stands near the bot as an NPC, and Forge Spirits wear
// their Dota model ("model yes" in the unit dump). Then the bot plays every
// other hero for 6 s each: attacks, then its spells at a fresh brute.
// Results go to the log, ending with the damage each spell part dealt
// ("[selftest] dmg ..."), so a run without the game shows what works.
import { addBot, Buttons, ground, Layers, log, type Pawn, type Player, trace } from 'modlock'

import { type Aim, aim, floorAt, groundAt } from '../core/aim'
import { controlled, switchUnit } from '../core/control'
import { Look } from '../core/look'
import { add, distance, flat, forward, scale } from '../core/math'
import type { HeroContext, HeroInstance } from '../heroes/hero'
import { defaultHero, heroes } from '../heroes/index'
import { combos } from '../heroes/invoker/invoke'
import { resetTally, tallyReport } from '../heroes/spell'
import { aiReport, allUnits, removeAll, spawnUnit } from '../mobs/ai'
import { dotaAttacks } from '../heroes/attacks.gen'
import { kinds } from '../mobs/kinds'
import { mobTeam } from '../mobs/spawner'
import { placeStandees } from '../world/npcs'

type Step = { at: number; run: () => void }

let started = 0
let bot: Player | undefined
let look: Look | undefined
let hero: HeroInstance | undefined
let steps: Step[] = []
let phase: 'wait-world' | 'wait-bot' | 'running' | 'done' = 'wait-world'
let waitedSince = 0

export function selfTestWorld(t: number): void {
  started = t
  phase = 'wait-bot'
  testYaw = undefined
  waitedSince = -1 // set on the first frame; the clock runs from frames
  bot = addBot({ name: 'InvokerBot', team: 2, hero: defaultHero.baseHero })
  log('[selftest] addBot', bot ? `slot ${bot.slot}` : 'refused')
}

/**
 * testYaw is the open direction the test plays along. The bot's own aim
 * can't be turned (its controller resets teleport angles), so until it is
 * set the spells use the bot's aim, and after it they aim along testYaw.
 */
let testYaw: number | undefined
/** testPitch tips the test's aim down so ground-targeted spells land ~600 units ahead. */
const testPitch = 6

function ctx(t: number): HeroContext | undefined {
  const pawn = bot?.pawn()
  if (!bot || !pawn || pawn.health <= 0) return undefined
  const ignore = look?.modelEntity !== undefined ? [look.modelEntity] : []
  const yaw = testYaw
  return {
    player: bot,
    pawn,
    now: t,
    aim: (range) => (yaw === undefined ? aim(pawn, range, ignore) : aimAlong(pawn, yaw, range, ignore)),
  }
}

/** aimAlong is core/aim's aim, cast from the bot's eye along yaw instead of its camera. */
function aimAlong(pawn: Pawn, yaw: number, range: number, ignore: readonly number[]): Aim {
  const origin = pawn.eyePosition
  const dir = forward({ pitch: testPitch, yaw, roll: 0 })
  const end = add(origin, scale(dir, range))
  const found = trace({ start: origin, end, ignore: [pawn.entity, ...ignore] })
  return found
    ? { origin, dir, point: found.position, entity: found.entity, hit: true }
    : { origin, dir, point: end, entity: 0, hit: false }
}

function plan(t: number): void {
  const at = (dt: number, run: () => void) => steps.push({ at: t + dt, run })
  at(0, () => {
    const c = ctx(t)!
    look = new Look(bot!, defaultHero.look!)
    look.attach(c.pawn, t)
    log('[selftest] look attached:', look.attached, 'model entity:', look.modelEntity ?? 'none', 'parented:', look.isParented)
    hero = defaultHero.create(bot!, look)
    resetTally()
    hero.spawned(c)
    const a = c.aim(3000)
    // The standing NPCs (Puck, Brewmaster): "[npcs] placed 2 of 2" when their models are mounted and precached.
    placeStandees(bot!, 0.2)
    log('[selftest] pawn at', fmt(c.pawn.position), 'camera', c.pawn.cameraPosition ? 'yes' : 'no', 'aim hit', a.hit, fmt(a.point))
  })
  at(1, () => {
    const c = ctx(t + 1)
    if (!c) return
    const dir = flat(c.aim(100).dir)
    let i = 0
    for (const id of ['trooper', 'neutral', 'gangster', 'brute'] as const) {
      const pos = add(c.pawn.position, scale(dir, 450 + i * 120))
      const u = spawnUnit(kinds[id], mobTeam, groundAt(pos))
      log('[selftest] spawn', id, u ? `entity ${u.npc.entity} read ${JSON.stringify(u.npc.read()?.health)}` : 'REFUSED')
      i++
    }
  })
  // Floor under a mob's feet: ground() starts inside its body and finds none;
  // floorAt (spells, mob steps) passes through bodies and finds the street.
  at(1.3, () => {
    const u = allUnits().find((m) => m.team === mobTeam && m.diedAt === 0)
    if (!u) return log('[selftest] floor check: no mob to stand under')
    const g = ground(u.position, { above: 80, below: 300 })
    const f = floorAt(u.position, 80, 300)
    log('[selftest] floor under', u.kind.id, `ground() ${g ? Math.round(g.z) : 'none'}, floorAt ${f ? Math.round(f.z) : 'none'}`, f ? 'ok' : 'FAIL')
  })
  // Floating orbs: orbit mode, cycling each orb's look, then back to pinned.
  for (const [dt, arg] of [[1.5, 'orbs orbit'], [2, 'orbs q'], [2.2, 'orbs w'], [2.4, 'orbs e'], [2.6, 'orbs attach'], [2.8, 'orbs']] as const) {
    at(dt, () => {
      const c = ctx(t + dt)
      if (c && hero?.command) log('[selftest]', arg, '->', hero.command(c, arg) ?? '')
    })
  }
  combos.forEach(([combo, spell], i) => {
    at(3 + i * 2.5, () => {
      const c = ctx(t + 3 + i * 2.5)
      if (!c || !hero?.command) return log('[selftest] bot not alive for', combo)
      hero.command(c, `cast ${combo}`)
      log('[selftest] cast', combo, spell.name, '| mobs', mobHealth())
    })
  })
  // Chaos Meteor again, on a brute standing in its path: the rock rolls over
  // it, then it walks back to the bot through the burning street.
  const meteorAt = 3 + combos.length * 2.5 + 3
  at(meteorAt, () => {
    const c = ctx(t + meteorAt)
    if (!c || !hero?.command) return log('[selftest] bot not alive for the meteor check')
    const a = c.aim(1600)
    const spot = groundAt(add(groundAt(a.point), scale(flat(a.dir), 350)))
    const u = spawnUnit(kinds.brute, mobTeam, spot)
    log('[selftest] meteor brute', u ? `entity ${u.npc.entity} at ${fmt(spot)}` : 'REFUSED')
    hero.command(c, 'cast EEW')
  })
  at(meteorAt + 7, () => {
    for (const u of allUnits()) {
      const s = u.npc.read()
      const dressed = u.kind.look ? (u.puppet ? ' model yes' : ' model MISSING') : ''
      log('[selftest] unit', u.kind.id, 'team', u.team, 'health', s ? `${s.health}/${s.maxHealth}` : 'gone', 'at', fmt(u.position) + dressed)
    }
    log('[selftest]', aiReport())
    for (const line of tallyReport()) log('[selftest] dmg', line)
  })
  // Every other hero on the same bot: its look, then keys 1-4 at a fresh brute.
  const others = heroes.filter((h) => h !== defaultHero)
  others.forEach((def, i) => {
    const t0 = meteorAt + 9 + i * 6
    at(t0, () => {
      const c = ctx(t + t0)
      if (!c) return log('[selftest] bot not alive for', def.id)
      // Each turn adds a brute: start every hero at full health, and keep
      // only the last few turns' brutes, or the bot dies partway through a
      // long roster (eleven brutes killed it by the 12th hero, 2026-12-02).
      bot!.heal(c.pawn.maxHealth)
      const brutes = allUnits().filter((u) => u.kind.id === 'brute')
      const old = new Set(brutes.slice(0, Math.max(0, brutes.length - 4)))
      removeAll((u) => old.has(u))
      hero?.dispose()
      look?.detach()
      look = def.look ? new Look(bot!, def.look) : undefined
      look?.attach(c.pawn, t + t0)
      hero = def.create(bot!, look)
      hero.spawned(c)
      resetTally()
      const a = c.aim(500)
      // Melee heroes get the brute in reach so their swings can land.
      const near = dotaAttacks[def.id as keyof typeof dotaAttacks]?.melee ? 130 : 300
      const u = spawnUnit(kinds.brute, mobTeam, groundAt(add(c.pawn.position, scale(flat(a.dir), near))))
      log('[selftest] hero', def.id, 'model', look ? (look.modelEntity !== undefined ? 'yes' : 'MISSING') : 'stock', '| brute', u ? 'up' : 'REFUSED')
    })
    // The auto attack first (an attack lands as its own tally line).
    for (const dt of [0.4, 0.8]) {
      at(t0 + dt, () => {
        const c = ctx(t + t0 + dt)
        if (c && hero?.command) log('[selftest]', def.id, 'attack', hero.command(c, 'attack') ?? 'swung', '| mobs', mobHealth())
      })
    }
    // A fifth spell (Earth Spirit's Stone Remnant, on Item 4) goes first: the
    // others use what it makes.
    // Again before spell 3, since spell 1 may have kicked the first one away
    // (Geomagnetic Grip pulls one back).
    if ((def.buttons & Buttons.item4) !== 0n) {
      for (const dt of [0.9, 2.9]) {
        at(t0 + dt, () => {
          const c = ctx(t + t0 + dt)
          if (c && hero?.command) log('[selftest]', def.id, 'cast 5', hero.command(c, 'cast 5') ?? '', '| mobs', mobHealth())
        })
      }
    }
    // Spells whose second press does the work (Ice Blast's release, Tiny's
    // Tree Throw) get pressed again a moment later.
    for (const [n, delay] of recasts[def.id] ?? []) {
      at(t0 + n + delay, () => {
        const c = ctx(t + t0 + n + delay)
        if (c && hero?.command) log('[selftest]', def.id, 'recast', n, hero.command(c, `cast ${n}`) ?? '', '| mobs', mobHealth())
      })
    }
    for (let n = 1; n <= 4; n++) {
      at(t0 + n, () => {
        const c = ctx(t + t0 + n)
        if (!c || !hero?.command) return log('[selftest] bot not alive for', def.id, 'cast', n)
        const said = hero.command(c, `cast ${n}`)
        log('[selftest]', def.id, 'cast', n, said ?? '', '| mobs', mobHealth())
      })
    }
    // Tab: a hero with copies (Meepo's clones, Tempest Double, phantasms)
    // swaps into one; the bot should land where it stood.
    at(t0 + 5.5, () => {
      const c = ctx(t + t0 + 5.5)
      const next = c ? controlled(bot!)[0] : undefined
      if (!c || !next) return
      const to = next.position
      const said = switchUnit(bot!)
      at(t0 + 5.7, () => {
        const p = bot!.pawn()?.position
        log('[selftest]', def.id, 'tab', said ?? 'switched', `${controlled(bot!).length} units`, p ? `landed ${Math.round(distance(p, to))}u from the copy's spot` : 'no pawn')
      })
    })
    at(t0 + 5.9, () => {
      // Summons (treants, Brewmaster's spirits) with their models.
      const summons = allUnits().filter((u) => u.kind.id !== 'brute' && u.kind.id !== 'forge_spirit')
      if (summons.length > 0) log('[selftest]', def.id, 'summons', summons.map((u) => `${u.kind.id}${u.kind.look ? (u.puppet ? '' : ' (model MISSING)') : ''}`).join(', '))
      const lines = tallyReport()
      if (lines.length === 0) log('[selftest] dmg', def.id, 'NO DAMAGE')
      for (const line of lines) log('[selftest] dmg', def.id, line)
    })
  })
  at(meteorAt + 9 + others.length * 6, () => {
    log('[selftest] done')
    phase = 'done'
  })
}

/**
 * recasts are the keys pressed a second time, by hero, and how many seconds
 * after the first press: the press that releases or throws. Ice Blast goes at
 * 0.2 s, while its tracer is still over the brute (it flies 1500 u/s and the
 * burst is ~285 wide), so the burst itself gets tested. Unstable Concoction
 * brews 0.8 s, then is thrown.
 */
const recasts: Record<string, readonly (readonly [key: number, delay: number])[]> = {
  alchemist: [[2, 0.8]],
  ancient_apparition: [[4, 0.2]],
  tiny: [[3, 0.5]],
  // Searing Arrows' key turns its autocast back on; a second Skeleton Walk ends the first, so the archers rise.
  clinkz: [[2, 0.2], [4, 0.3]],
}

export function selfTestFrame(t: number): void {
  if (phase === 'wait-bot') {
    if (waitedSince < 0) waitedSince = t
    const c = ctx(t)
    if (c) {
      phase = 'running'
      log('[selftest] bot alive after', (t - waitedSince).toFixed(1), 's, hero', c.pawn.hero)
      // Play down the most open street, so the mobs spawn where they can walk
      // to the bot and the spells have room.
      const { yaw, free } = openYaw(c.pawn)
      testYaw = yaw
      log('[selftest] playing along yaw', yaw, `(${Math.round(free)}u clear)`)
      plan(t + 0.5)
    } else if (t - waitedSince > 30) {
      log('[selftest] bot never got a hero; giving up')
      phase = 'done'
    }
    return
  }
  if (phase !== 'running') return
  const c = ctx(t)
  look?.frame(bot?.pawn(), t)
  if (c) hero?.frame(c)
  const due = steps.filter((s) => s.at <= t)
  steps = steps.filter((s) => s.at > t)
  for (const s of due) s.run()
  void started
}

/** selfTestDamaged lets the bot's hero see hits (Cold Snap procs). */
export function selfTestHero(): HeroInstance | undefined {
  return hero
}

/** mobHealth lists each live mob as kind:health, to read off what each spell did. */
function mobHealth(): string {
  const up = allUnits().filter((u) => u.team === mobTeam && u.diedAt === 0)
  return up.length === 0 ? 'none' : up.map((u) => `${u.kind.id}:${u.npc.read()?.health ?? '?'}`).join(' ')
}

/** openYaw finds the level direction from the pawn with the longest clear line, up to 1600 units. */
function openYaw(pawn: Pawn): { yaw: number; free: number } {
  let best = { yaw: pawn.eyeAngles.yaw, free: -1 }
  for (let i = 0; i < 16; i++) {
    const yaw = i * 22.5
    const r = (yaw * Math.PI) / 180
    const dir = { x: Math.cos(r), y: Math.sin(r), z: 0 }
    let free = 1600
    for (const height of [30, 60]) {
      const start = { ...pawn.position, z: pawn.position.z + height }
      const hit = trace({ start, end: add(start, scale(dir, 1600)), layers: Layers.solid | Layers.playerClip, ignore: [pawn.entity] })
      if (hit && !hit.startSolid) free = Math.min(free, distance(start, hit.position))
    }
    if (free > best.free) best = { yaw, free }
  }
  return best
}

function fmt(v: { x: number; y: number; z: number }): string {
  return `(${v.x.toFixed(0)}, ${v.y.toFixed(0)}, ${v.z.toFixed(0)})`
}
