// /cinema epic <hero> <hero> <hero> <hero>: four heroes, two a side.
// /cinema 10: ten heroes picked at random, five a side.
//
// Filmed on the bridge over mid (`bridge`, the DOTALOCK stage). The camera
// swoops in and introduces each hero (its own Dota greeting, its name card),
// then rises to one high, still shot over the whole field for the match-up
// and the fight: a charge, auto attacks, every hero's spells traded back and
// forth, and the winning side's finishers (their ultimates), one per fallen
// foe. The winners take their victory pose and the camera flies home.
//
// The first half of the heroes are Radiant (on the left of the battle
// shot), the rest Dire. Who wins is a coin toss each take. The battle itself
// is cinema/battle.ts (puppets, attacks, reactions) and cinema/moves.ts
// (each hero's spells, with Dota's particles and sounds).
import type { Vector } from 'modlock'

import { floorAt } from '../core/aim'
import { add, flat, forward, scale, sub } from '../core/math'
import { bodyOf, standSpot } from '../core/nav'
import { dotaModels, type DotaModelName } from '../core/models.gen'
import { dotaPuppet } from '../core/puppet'
import { greetings, voices } from '../core/voice.gen'
import { Battle, type FighterSpec, isMelee, pickLine, prepareAttack, type Side } from './battle'
import type { Beat, CastMember, Clip, Cue, Scene, Shot, Stagehand } from './clip'
import { bridge } from './clips/dotalock'
import { kits } from './moves'
import { faceHeights } from './showcase'
import { portrait, wide } from './shots'
import type { Mark, Stage } from './stage'

/** fights reports whether a hero has battle moves (cinema/moves.ts). */
export function fights(id: string): boolean {
  return id in kits
}

export interface EpicHero {
  readonly id: string
  readonly name: string
  readonly model: DotaModelName
}

/** Layout is how a battle of a given size stands and is framed. */
interface Layout {
  /** apart is how far each side's front stands from the middle. */
  readonly apart: number
  /** spacing is the gap between a side's heroes, along the line. */
  readonly spacing: number
  /** wedge sets each hero further back the further it stands from its side's middle, so none hides another. */
  readonly wedge: number
  /** field is the battle camera: distance back and height. */
  readonly back: number
  readonly height: number
}

const layouts: Record<number, Layout> = {
  2: { apart: 290, spacing: 170, wedge: 0, back: 560, height: 340 },
  // The deck is about 400 wide: five abreast fit 75 apart, the outer ones
  // further back along the bridge so the camera sees between them.
  5: { apart: 260, spacing: 75, wedge: 60, back: 780, height: 460 },
}
const layoutFor = (n: number): Layout => layouts[n] ?? layouts[n <= 2 ? 2 : 5]

const up = (v: Vector, z: number): Vector => ({ ...v, z: v.z + z })
const yawVector = (yaw: number): Vector => forward({ pitch: 0, yaw, roll: 0 })
const mean = (ps: readonly Vector[]): Vector => scale(ps.reduce((s, p) => add(s, p), { x: 0, y: 0, z: 0 }), 1 / Math.max(1, ps.length))

/** sideAt is the middle of a side's marks: where it stands now. */
function sideAt(scene: Scene, side: Side): Vector {
  const ps = [...scene.marks].filter(([id]) => id.startsWith(side)).map(([, m]) => m.at)
  return ps.length ? mean(ps) : scene.stage.center
}

/**
 * field is the battle's one camera: high off the side of the bridge, looking
 * down on all of it (Radiant left, Dire right), and still. It's
 * built from the stage, not the fighters, so it doesn't move while they do.
 * The user's call: a fixed wide view reads better than cuts and orbits.
 */
function field(layout: Layout, fov = 64): Shot {
  return (scene) => {
    const c = scene.stage.center
    return { eye: up(add(c, scale(yawVector(scene.stage.yaw + 180), layout.back)), layout.height), look: up(c, 40), fov }
  }
}

/** winners frames the side still standing, rising and drifting round. */
function winners(side: Side, n: number): Shot {
  const back = n > 2 ? 430 : 300
  return (scene, held) => {
    const c = sideAt(scene, side)
    const eye = up(add(c, scale(yawVector(scene.stage.yaw + 180 + 5 * held), back + 10 * held)), 50 + 26 * held)
    return { eye, look: up(c, 55), fov: 60 }
  }
}

/** slotsFor names each side's places: a1..an Radiant, b1..bn Dire. */
function slotsFor(n: number): string[] {
  return [...Array.from({ length: n }, (_, i) => `a${i + 1}`), ...Array.from({ length: n }, (_, i) => `b${i + 1}`)]
}

/**
 * stand puts each side in a line facing the other, Radiant on the left of
 * the battle shot: the line runs away from the camera, and with a wedge its
 * outer heroes stand back, so the camera sees past the front ones.
 */
function stand(stage: Stage, n: number, layout: Layout): Map<string, Mark> {
  const fwd = yawVector(stage.yaw)
  const right = yawVector(stage.yaw - 90)
  const marks = new Map<string, Mark>()
  for (const slot of slotsFor(n)) {
    const s = slot[0] === 'a' ? -1 : 1
    const k = Number(slot.slice(1)) - 1 - (n - 1) / 2
    const out = layout.apart + Math.abs(k) * layout.wedge
    const spot = add(stage.center, add(scale(right, s * out), scale(fwd, k * layout.spacing)))
    // In the open on the deck: not in its railing, not off its side (core/nav.ts).
    const at = standSpot(floorAt(spot, 150, 300) ?? spot, bodyOf(), { search: 90, level: stage.center.z, tolerance: 80 })
    marks.set(slot, { at, yaw: s < 0 ? stage.yaw - 90 : stage.yaw + 90 })
  }
  return marks
}

/**
 * battleSpots are where a battle of `heroes` heroes (4 or 10) stands on the
 * bridge, by slot (a1.. Radiant, b1.. Dire): the live rematch (bots/rematch.ts)
 * starts its heroes there.
 */
export function battleSpots(heroes: number): Map<string, Mark> {
  const n = heroes >= 10 ? 5 : 2
  return stand(bridge(), n, layoutFor(n))
}

/** charge sends each pair at each other: melee heroes close in, ranged heroes step up and stay back. */
function charge(battle: Battle, n: number): void {
  for (let i = 1; i <= n; i++) {
    const a = battle.fighter(`a${i}`)
    const b = battle.fighter(`b${i}`)
    if (!a || !b) continue
    const dir = flat(sub(b.pos, a.pos))
    const mid = scale(add(a.pos, b.pos), 0.5)
    const ma = isMelee(a.hero)
    const mb = isMelee(b.hero)
    let ta: Vector
    let tb: Vector
    if (ma && mb) {
      ta = add(mid, scale(dir, -70))
      tb = add(mid, scale(dir, 70))
    } else if (ma) {
      tb = add(b.pos, scale(dir, -70))
      ta = add(tb, scale(dir, -135))
    } else if (mb) {
      ta = add(a.pos, scale(dir, 70))
      tb = add(ta, scale(dir, 135))
    } else {
      ta = add(a.pos, scale(dir, 90))
      tb = add(b.pos, scale(dir, -90))
    }
    battle.walk(a, floorAt(ta, 150, 300) ?? ta, 420)
    battle.walk(b, floorAt(tb, 150, 300) ?? tb, 420)
  }
}

const teamName: Record<Side, string> = { a: 'Radiant', b: 'Dire', n: 'Neutral' }

/**
 * epicClip makes the clip for an even number of heroes (four or ten): the
 * first half Radiant, the rest Dire, filmed on the mid bridge (or where
 * the player stands: startCinema's here).
 */
export function epicClip(picked: readonly EpicHero[]): Clip {
  const n = picked.length >= 10 ? 5 : 2
  const layout = layoutFor(n)
  const slots = slotsFor(n)
  const heroes = slots.map((slot, i) => ({ slot, ...picked[i % picked.length] }))
  const name = (slot: string) => heroes.find((h) => h.slot === slot)?.name ?? slot
  const heroOf = (slot: string) => heroes.find((h) => h.slot === slot)!.id
  const cast: CastMember[] = heroes.map((h) => ({ id: h.slot, name: h.name, model: h.model, look: dotaPuppet(h.model), height: faceHeights[h.id] ?? 60 }))
  const specs: FighterSpec[] = heroes.map((h) => ({ slot: h.slot, hero: h.id, name: h.name, model: h.model, side: h.slot[0] as Side, height: faceHeights[h.id] ?? 60 }))
  for (const h of heroes) prepareAttack(h.id, h.model)
  let battle: Battle | undefined
  const act = (at: number, fn: (b: Battle, hand: Stagehand) => void): Cue => ({
    at,
    act: (hand) => {
      if (!battle) return
      battle.sync(hand)
      fn(battle, hand)
    },
  })
  const cast1 = (at: number, who: string, spell: 0 | 1 | 'finisher', target: string): Cue =>
    act(at, (b) => {
      const kit = kits[heroOf(who)]
      const move = spell === 'finisher' ? kit?.finisher : kit?.spells[spell]
      const f = b.fighter(who)
      let t = b.fighter(target)
      // A fallen target: the nearest enemy still standing.
      if (f && !t?.alive) t = b.enemiesOf(f)[0]
      if (f && t) b.cast(f, move, t, spell === 'finisher')
    })

  // Who wins is a coin toss.
  const win: Side = Math.random() < 0.5 ? 'a' : 'b'
  const lose: Side = win === 'a' ? 'b' : 'a'
  const w = Array.from({ length: n }, (_, i) => `${win}${i + 1}`)
  const l = Array.from({ length: n }, (_, i) => `${lose}${i + 1}`)
  const finisherLands = (slot: string) => {
    const f = kits[heroOf(slot)]?.finisher
    return (f?.lands ?? 1) + (f?.close ? 0.8 : 0)
  }

  // The introductions: each hero's own greeting, its card as it speaks. Ten
  // heroes get shorter lines and quicker moves, so the roll call keeps moving.
  const longest = n > 2 ? 3.2 : 4.2
  const intro: Beat[] = slots.map((slot, i) => {
    const say = pickLine(greetings[heroOf(slot)], longest)
    const m = dotaModels[cast[i].model] as { spawn?: string; sequences: readonly string[] }
    const gesture = m.spawn ?? m.sequences.find((s) => /victory/.test(s))
    const at = 0.2
    const cues: Cue[] = [{ at: 0, card: slot, seconds: at + (say?.seconds ?? 2) + 0.9 }]
    if (say) cues.push({ at, voice: say, who: slot })
    if (gesture) cues.push({ at: 0, gesture, who: slot })
    return {
      label: `meet ${slot}`,
      shot: portrait(slot, { side: slot[0] === 'a' ? 22 : -22, distance: 165, closest: 120 }),
      move: { seconds: i === 0 ? 2.2 : n > 2 ? 1.3 : 1.7, path: 'orbit' as const },
      hold: at + (say?.seconds ?? 2) + (n > 2 ? 0.3 : 0.5),
      cues,
    }
  })

  // The fight, timed by beats that all hold the same still shot.
  const pace = n > 2 ? 1.6 : 2.4
  const fight: [string, number, Cue[]][] = [
    ['charge', 2.8, [act(0, (b) => charge(b, n)), act(1.5, (b) => (b.skirmish = true))]],
    ['clash', 3.0, []],
    // Every hero's first spell: each winner and the foe across from it trade.
    ...w.map((s, i): [string, number, Cue[]] => [`${s} and ${l[i]} trade`, pace, [cast1(0, s, 0, l[i]), cast1(0.9, l[i], 0, s)]]),
    ['melee', n > 2 ? 1.2 : 2.0, []],
    // Every hero's second spell, at the next foe along.
    ...w.map((s, i): [string, number, Cue[]] => [`${l[i]} and ${s} strike`, pace, [cast1(0, l[i], 1, w[(i + 1) % n]), cast1(0.9, s, 1, l[(i + 1) % n])]]),
    // The winners' ultimates, one per foe; in a 5v5 they come close together.
    ...w.map((s, i): [string, number, Cue[]] => {
      const last = i === n - 1
      const hold = last ? finisherLands(s) + 2.2 : n > 2 ? 1.8 : finisherLands(s) + 2.0
      return [`${s} finishes ${l[i]}`, hold, [act(0, (b) => b.hold(b.fighter(l[i])!, 1)), cast1(0.3, s, 'finisher', l[i])]]
    }),
  ]

  const beats: Beat[] = [
    // High over the bridge: the two sides facing each other.
    { label: 'establishing', shot: wide({ bearing: 180, distance: layout.back + 150, height: layout.height, spin: 2.5, aim: 20 }), move: { seconds: 0 }, hold: 2.0 },
    ...intro,
    // The match-up, then the whole fight from one high, still camera.
    {
      label: 'versus',
      shot: field(layout),
      move: { seconds: 2.4, path: 'line', ease: 'inOut' },
      hold: 2.8,
      cues: [
        { at: -0.3, title: true, text: 'Radiant vs Dire', subtitle: n > 2 ? `${n} v ${n}` : `${name('a1')} & ${name('a2')}   ·   ${name('b1')} & ${name('b2')}` },
        { at: 2.4, title: false },
      ],
    },
    ...fight.map(([label, hold, cues]): Beat => ({ label, shot: field(layout), move: { seconds: 0, path: 'cut' }, hold, cues })),
    victory(),
  ]

  function victory(): Beat {
    const [first, second] = w
    const k1 = pickLine(voices[heroOf(first)]?.kill, 3.5)
    const k2 = pickLine(voices[heroOf(second)]?.kill, 3.5)
    const t2 = 0.6 + (k1?.seconds ?? 1.5) + 0.2
    const cues: Cue[] = [
      act(-0.2, (b, hand) => {
        b.skirmish = false
        // They turn to the camera's side and take their bows.
        const toward = add(sideAt(hand.scene, win), scale(yawVector(hand.scene.stage.yaw + 180), 600))
        for (const s of w) {
          const f = b.fighter(s)
          if (f) b.victory(f, toward)
        }
      }),
      { at: 0.6, title: true, text: `${teamName[win]} Victory`, subtitle: n > 2 ? w.map(name).join('  ·  ') : `${name(first)} & ${name(second)}` },
    ]
    if (k1) cues.push({ at: 0.6, voice: k1, who: first })
    if (k2) cues.push({ at: t2, voice: k2, who: second })
    return { label: 'victory', shot: winners(win, n), move: { seconds: 2.0, path: 'orbit' }, hold: t2 + (k2?.seconds ?? 1.5) + 2.5, cues }
  }

  return {
    id: 'epic',
    title: 'Dotalock',
    stage: bridge,
    cast,
    marks: (stage) => {
      const marks = stand(stage, n, layout)
      battle = new Battle(specs, marks)
      return marks
    },
    beats,
    ends: true,
    preroll: { move: { seconds: 3.2, path: 'line' }, hold: 4 },
    leave: { seconds: 3, path: 'orbit' },
    frame: (hand) => battle?.frame(hand),
    end: () => battle?.end(),
  }
}
