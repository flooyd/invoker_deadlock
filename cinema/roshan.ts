// /cinema roshan [heroes...]: four Radiant heroes take on Roshan in his pit
// (Deadlock's Mid Boss pit under the mid bridge, mobs/roshan.ts), two Dire
// heroes ambush them, and the Aegis of the Immortal is claimed.
//
// Invoker is always there, and always opens: his Cold Snap bounces off
// Roshan's Linken's Sphere and he asks "Did I mix my magics?" as the fight
// goes on (the user's call). The other five are the heroes named, the rest
// picked at random: three more Radiant, then the two Dire.
//
// The story, beat by beat:
//   the pit, Roshan roars; the four are introduced at the pit's mouth;
//   they charge; the Linken's; everyone's first spells; Bash; Slam;
//   second spells; Grab and Throw; the Dire blink in (Ambush!) and are cut
//   down; Revenge Roar; the Radiant's ultimates, Invoker's last; "Roshan has
//   fallen to the Radiant!"; the Aegis drops in its spotlight; Invoker walks
//   over and takes it ("Immortality!"); Radiant victory.
//
// Roshan is a battle fighter with `boss` (hooks, kicks, tosses and hexes
// don't move or change him; stuns hold him half a second) and `size` (heroes
// stand further off). His blows, Bash, Slam, Grab and Throw and Revenge Roar
// are his Dota animations, particles and sounds (the same as the live boss).
// The fight is filmed like /cinema epic, from one still camera, under the
// pit's ceiling (z about -190, 640 above the floor); only the ambush and the
// finale cut away.
import { log, type Vector } from 'modlock'

import { floorAt } from '../core/aim'
import { dotaOnly } from '../core/dotafx'
import { sound, soundAtPoint } from '../core/effects'
import { add, distance, flat, forward, scale, sub } from '../core/math'
import { bodyOf, sees, standSpot } from '../core/nav'
import { dotaModels, type DotaModelName } from '../core/models.gen'
import { dotaPuppet } from '../core/puppet'
import { greetings, voices } from '../core/voice.gen'
import { aegisModel, pit, roshanFx, roshanSound } from '../mobs/roshan'
import { Battle, type Fighter, type FighterSpec, isMelee, type Move, pickLine, prepareAttack, setAttackLook } from './battle'
import type { Beat, CastMember, Clip, Cue, Scene, Shot, Stagehand } from './clip'
import type { EpicHero } from './epic'
import { kits } from './moves'
import { faceHeights } from './showcase'
import { fit, portrait, wide } from './shots'
import type { Mark, Stage } from './stage'

const blinkOut = dotaOnly('particles/items_fx/blink_dagger_start.vpcf')
const blinkIn = dotaOnly('particles/items_fx/blink_dagger_end.vpcf')

/** Roshan at Dota scale: his face about 125 up, his body about 70 wider than a hero's. */
const roshanHeight = 125
const roshanSize = 70

setAttackLook('roshan', {
  melee: true,
  anims: ['roshan_attack', 'roshan_attack2'],
  steer: false,
  speed: 0,
  swing: roshanSound.preAttack,
  hit: roshanSound.attack,
})

const up = (v: Vector, z: number): Vector => ({ ...v, z: v.z + z })
const yawVector = (yaw: number): Vector => forward({ pitch: 0, yaw, roll: 0 })
const mean = (ps: readonly Vector[]): Vector => scale(ps.reduce((s, p) => add(s, p), { x: 0, y: 0, z: 0 }), 1 / Math.max(1, ps.length))
const onFloor = (v: Vector): Vector => floorAt(v, 150, 300) ?? v

/** The pit's stage: Roshan's spot, the heroes coming in from the south (the camera's side). */
function pitStage(): Stage {
  return { center: pit(), yaw: 90 }
}

/**
 * The battle camera: high off the pit's south-west side, under the ceiling,
 * and still, but it reframes (eases out or in) whenever a fighter nears the
 * picture's edge, so nobody fights off camera (shots.ts fit).
 */
function field(fighters: () => readonly Vector[]): Shot {
  return fit(fighters, { bearing: 215, pitch: 27, fov: 66, near: 520, far: 1100, room: 0.72, still: true })
}

/** around frames a point on the stage (the Aegis, the fallen Roshan) from low and near, drifting. */
function around(at: (scene: Scene) => Vector, o: { bearing: number; back: number; height: number; aim: number; spin?: number; fov?: number }): Shot {
  return (scene, held) => {
    const c = at(scene)
    const eye = up(add(c, scale(yawVector(scene.stage.yaw + o.bearing + (o.spin ?? 4) * held), o.back)), o.height)
    return { eye, look: up(c, o.aim), fov: o.fov ?? 55 }
  }
}

/** sideAt is the middle of the marks whose ids start with prefix (a side, still standing or not). */
function sideAt(scene: Scene, prefix: string): Vector {
  const ps = [...scene.marks].filter(([id]) => id.startsWith(prefix)).map(([, m]) => m.at)
  return ps.length ? mean(ps) : scene.stage.center
}

/** The Linken's Sphere: Invoker's Cold Snap, blocked. Nothing lands. */
const linkensSnap: Move = {
  spell: 'cold_snap',
  anim: 'cold_snap',
  seconds: 1.0,
  lands: 0.3,
  run(a) {
    a.later(0.25, () => {
      a.fx(roshanFx.linkens, a.foe.chest(), { parent: a.foe.entity, seconds: 2.5 })
      a.sound(a.foe.entity, roshanSound.linkens)
    })
  },
}

// ---------------------------------------------------------------- Roshan's moves

function bash(b: Battle, r: Fighter, t: Fighter | undefined): void {
  if (!r.alive || !t?.alive) return
  r.walk = undefined
  r.face(t.pos)
  b.hold(r, 1.1)
  r.puppet?.play('roshan_bash', 1.0, b.time)
  sound(r.entity, roshanSound.preAttack)
  b.later(0.4, () => {
    if (!r.alive || !t.alive) return
    b.fx(roshanFx.bash, t.chest(), { parent: t.entity, seconds: 2 })
    sound(t.entity, roshanSound.bash)
    b.hit(t, r.pos, { stun: 1.65 })
  })
}

function slam(b: Battle, r: Fighter): void {
  if (!r.alive) return
  r.walk = undefined
  b.hold(r, 1.2)
  r.puppet?.play('roshan_slam', 1.0, b.time)
  b.later(0.47, () => {
    if (!r.alive) return
    b.fx(roshanFx.slam, r.pos, { points: { 1: { x: 350, y: 350, z: 350 } }, seconds: 3 })
    soundAtPoint(r.pos, roshanSound.slam)
    for (const f of b.enemiesOf(r)) if (distance(f.pos, r.pos) <= 420) b.hit(f, r.pos, { lift: { height: 40, seconds: 0.5 } })
  })
}

function grabAndThrow(b: Battle, r: Fighter, t: Fighter | undefined): void {
  if (!r.alive || !t?.alive) return
  r.walk = undefined
  r.face(t.pos)
  b.hold(r, 2.3)
  b.hold(t, 3.4)
  r.puppet?.play('grab', 2.0, b.time)
  sound(r.entity, roshanSound.grab)
  const away = flat(sub(t.pos, r.pos))
  const len = Math.hypot(away.x, away.y) || 1
  const dir = scale(away, 1 / len)
  // Up into his fist...
  b.later(0.5, () => {
    if (!r.alive || !t.alive) return
    b.hit(t, r.pos, { lift: { height: 120, seconds: 0.75, land: add(r.pos, scale(dir, roshanSize + 60)) } })
  })
  // ...and flung across the pit.
  b.later(1.3, () => {
    if (!r.alive || !t.alive) return
    sound(t.entity, roshanSound.throw)
    const land = onFloor(add(r.pos, scale(dir, 720)))
    b.hit(t, r.pos, { lift: { height: 260, seconds: 1.1, land } })
    b.later(1.1, () => {
      if (!t.alive) return
      sound(t.entity, roshanSound.throwImpact)
      b.fx(roshanFx.slam, t.pos, { points: { 1: { x: 140, y: 140, z: 140 } }, seconds: 2 })
      b.stun(t, 0.9)
    })
  })
}

function revengeRoar(b: Battle, r: Fighter): void {
  if (!r.alive) return
  r.walk = undefined
  b.hold(r, 2.0)
  r.puppet?.play('roar', 1.833, b.time)
  b.later(0.5, () => {
    if (!r.alive) return
    b.fx(roshanFx.roar, r.pos, { parent: r.entity, seconds: 3 })
    sound(r.entity, roshanSound.roar)
    sound(r.entity, roshanSound.roarLayer)
    for (const f of b.enemiesOf(r)) if (distance(f.pos, r.pos) <= 650) b.hit(f, r.pos, { stun: 0.4 })
  })
}

// ---------------------------------------------------------------- The clip

/**
 * roshanClip films Invoker and three more Radiant heroes against Roshan,
 * two Dire heroes ambushing them. others: the five besides Invoker, in
 * order (Radiant first).
 */
export function roshanClip(invoker: EpicHero, others: readonly EpicHero[]): Clip {
  const radiant = [invoker, ...others.slice(0, 3)]
  const dire = others.slice(3, 5)
  const heroes = [
    ...radiant.map((h, i) => ({ slot: `a${i + 1}`, ...h })),
    ...dire.map((h, i) => ({ slot: `b${i + 1}`, ...h })),
  ]
  const a = radiant.map((_, i) => `a${i + 1}`)
  const d = dire.map((_, i) => `b${i + 1}`)
  const name = (slot: string) => heroes.find((h) => h.slot === slot)?.name ?? slot
  const heroOf = (slot: string) => heroes.find((h) => h.slot === slot)?.id ?? ''
  const height = (id: string) => faceHeights[id] ?? 60

  const roshanModel: DotaModelName = 'roshan'
  const cast: CastMember[] = [
    ...heroes.map((h) => ({ id: h.slot, name: h.name, model: h.model, look: dotaPuppet(h.model), height: height(h.id) })),
    { id: 'rosh', name: 'Roshan', model: roshanModel, look: dotaPuppet(roshanModel, { attack: 'roshan_attack' }), height: roshanHeight },
  ]
  const specs: FighterSpec[] = [
    ...heroes.map((h) => ({ slot: h.slot, hero: h.id, name: h.name, model: h.model, side: h.slot[0] as 'a' | 'b', height: height(h.id) })),
    { slot: 'rosh', hero: 'roshan', name: 'Roshan', model: roshanModel, side: 'n', height: roshanHeight, size: roshanSize, interval: 1.6, boss: true },
  ]
  for (const h of heroes) prepareAttack(h.id, h.model)

  let battle: Battle | undefined
  /** inFight is the chest of every fighter standing and seen (not the hidden Dire, not the fallen), for the shots that keep them all in frame. */
  const inFight = (side?: string): Vector[] => (battle?.fighters ?? []).filter((f) => f.alive && f.alpha > 0 && (!side || f.side === side)).map((f) => f.chest())
  // One battle camera from the versus card to the last blow, so it holds its framing from beat to beat.
  const battleShot = field(() => inFight())
  let hidden = false
  let aegis: { prop?: { remove(): void }; glow?: { remove(now?: boolean): void }; at: Vector } | undefined
  const act = (at: number, fn: (b: Battle, hand: Stagehand) => void): Cue => ({
    at,
    act: (hand) => {
      if (!battle) return
      battle.sync(hand)
      fn(battle, hand)
    },
  })
  const rosh = (b: Battle) => b.fighter('rosh')!
  /** castAt: who casts spell (0, 1, the finisher, or a move of its own) at target. kills: target falls when it lands. */
  const castAt = (at: number, who: string, spell: 0 | 1 | 'finisher' | Move, target: string, kills = false): Cue =>
    act(at, (b) => {
      const kit = kits[heroOf(who)]
      const move = typeof spell === 'object' ? spell : spell === 'finisher' ? kit?.finisher : kit?.spells[spell]
      const f = b.fighter(who)
      let t = b.fighter(target)
      if (f && !t?.alive) t = target === 'rosh' ? undefined : b.enemiesOf(f).find((e) => e.slot !== 'rosh')
      if (f && t) b.cast(f, move, t, kills)
    })
  const lands = (slot: string) => {
    const f = kits[heroOf(slot)]?.finisher
    return (f?.lands ?? 1) + (f?.close ? 0.8 : 0)
  }
  /** fightRoshan points every Radiant hero still standing at Roshan. */
  const allOnRoshan = (b: Battle) => {
    for (const s of a) {
      const f = b.fighter(s)
      if (f) f.foe = rosh(b)
    }
  }

  // The introductions: Roshan roars, then each Radiant hero's own greeting.
  const intro: Beat[] = a.map((slot, i) => {
    const say = pickLine(greetings[heroOf(slot)], 3.2)
    const m = dotaModels[cast[i].model] as { spawn?: string; sequences: readonly string[] }
    const gesture = m.spawn ?? m.sequences.find((s) => /victory/.test(s))
    const cues: Cue[] = [{ at: 0, card: slot, seconds: 0.2 + (say?.seconds ?? 2) + 0.8 }]
    if (say) cues.push({ at: 0.2, voice: say, who: slot })
    if (gesture) cues.push({ at: 0, gesture, who: slot })
    return {
      label: `meet ${slot}`,
      shot: portrait(slot, { side: i % 2 ? -24 : 24, distance: 165, closest: 120 }),
      move: { seconds: i === 0 ? 2.0 : 1.3, path: 'orbit' as const },
      hold: 0.2 + (say?.seconds ?? 2) + 0.35,
      cues,
    }
  })

  const [a1, a2, a3, a4] = a
  const [b1, b2] = d
  const melee = (slot: string) => isMelee(heroOf(slot))
  // Roshan's first foe is the first melee hero (he walks into the thick of it), else a2.
  const tank = a.slice(1).find(melee) ?? a2
  const thrown = a.slice(1).find((s) => s !== tank) ?? a3

  const fight: [string, number, Cue[]][] = [
    [
      'charge',
      2.6,
      [
        act(0, (b, hand) => {
          const r = rosh(b)
          allOnRoshan(b)
          r.foe = b.fighter(tank)
          // Melee heroes run in to his flanks; the ranged ones step up and stay off.
          // All on his front, the side they came in from (the camera's): an arc
          // a1 to a4, left to right, each spot in the open in the pit.
          const front = flat(sub(sideAt(hand.scene, 'a'), r.pos))
          const yaw = (Math.atan2(front.y, front.x) * 180) / Math.PI
          a.forEach((s, i) => {
            const f = b.fighter(s)
            if (!f) return
            const side = (i - (a.length - 1) / 2) * 45
            const off = melee(s) ? 135 + roshanSize : 470
            const want = onFloor(add(r.pos, scale(yawVector(yaw + side), off)))
            b.walk(f, standSpot(want, f.body, { search: 120, level: r.pos.z, tolerance: 40, within: r.pos }), 430)
          })
        }),
        act(1.4, (b) => (b.skirmish = true)),
      ],
    ],
    // Invoker opens: Cold Snap into the Linken's Sphere.
    ['linkens', 3.0, [castAt(0, a1, linkensSnap, 'rosh'), { at: 1.5, say: 'invoker_mix', who: a1 }]],
    ['first spells', 2.6, [castAt(0, a2, 0, 'rosh'), castAt(0.8, a3, 0, 'rosh'), castAt(1.6, a4, 0, 'rosh')]],
    ['bash', 1.8, [act(0, (b) => bash(b, rosh(b), b.fighter(tank)))]],
    ['sun strike', 2.0, [castAt(0, a1, 1, 'rosh')]],
    ['slam', 2.2, [act(0, (b) => slam(b, rosh(b)))]],
    ['second spells', 2.6, [castAt(0, a2, 1, 'rosh'), castAt(0.8, a3, 1, 'rosh'), castAt(1.6, a4, 1, 'rosh')]],
    ['grab and throw', 3.4, [act(0, (b) => grabAndThrow(b, rosh(b), b.fighter(thrown)))]],
  ]
  const ambush: Beat = {
    label: 'ambush',
    // From behind the Radiant, the two blinking in on either side: everyone in frame.
    shot: fit(() => inFight(), { bearing: 160, spin: 3, pitch: 23, fov: 72, near: 400, far: 1100, room: 0.75, still: true }),
    move: { seconds: 0.6, path: 'orbit' },
    hold: 3.4,
    cues: [
      act(0, (b, hand) => {
        const r = rosh(b)
        d.forEach((s, i) => {
          const f = b.fighter(s)
          if (!f) return
          // Either side of the Radiant (in front of Roshan, on the pit's floor).
          const spot = onFloor(add(hand.scene.stage.center, add(scale(yawVector(90), -150), scale(yawVector(0), (i === 0 ? -1 : 1) * 420))))
          b.fx(blinkOut, f.pos, { seconds: 2 })
          b.teleport(f, spot, r.pos)
          b.fade(f, 255)
          b.fx(blinkIn, spot, { seconds: 2 })
          sound(f.entity, roshanSound.blink)
          f.busyUntil = b.time
          f.foe = b.fighter(i === 0 ? a1 : a4)
        })
      }),
      { at: 0.2, title: true, text: 'Ambush!', subtitle: dire.map((h) => h.name).join('  &  ') },
      castAt(0.7, b1, 0, a1),
      castAt(1.5, b2, 0, a4),
      { at: 2.9, title: false },
    ],
  }
  const turn: [string, number, Cue[]][] = [
    [
      'turn on them',
      2.6,
      [
        act(0, (b) => {
          // a3 and a4 turn on the ambushers; Invoker and a2 keep at Roshan.
          const f3 = b.fighter(a3)
          const f4 = b.fighter(a4)
          if (f3) f3.foe = b.fighter(b1)
          if (f4) f4.foe = b.fighter(b2)
        }),
        castAt(0, a4, 0, b2),
        castAt(0.9, b1, 1, a3),
        castAt(1.6, b2, 1, a4),
      ],
    ],
    ['revenge roar', 2.4, [act(0, (b) => revengeRoar(b, rosh(b)))]],
    [`${a4} finishes ${b2}`, lands(a4) + 1.4, [act(0, (b) => b.hold(b.fighter(b2)!, 2)), castAt(0.2, a4, 'finisher', b2, true)]],
    [`${a3} finishes ${b1}`, lands(a3) + 1.4, [act(0, (b) => b.hold(b.fighter(b1)!, 2)), castAt(0.2, a3, 'finisher', b1, true)]],
    ['back to roshan', 1.6, [act(0, (b) => allOnRoshan(b))]],
    [`${a2} ultimate`, lands(a2) + 1.0, [castAt(0, a2, 'finisher', 'rosh')]],
    // Invoker ends it.
    ['invoker ends it', lands(a1) + 0.9, [act(0, (b) => b.hold(rosh(b), 3)), castAt(0.1, a1, 'finisher', 'rosh', true)]],
  ]

  const roshAt = (scene: Scene) => scene.marks.get('rosh')?.at ?? scene.stage.center
  const aegisAt = (scene: Scene) => aegis?.at ?? roshAt(scene)
  const finale: Beat[] = [
    {
      label: 'roshan falls',
      shot: around(roshAt, { bearing: 200, back: 420, height: 170, aim: 60, spin: 5, fov: 60 }),
      move: { seconds: 1.4, path: 'orbit' },
      hold: 3.6,
      cues: [
        act(-1.2, (b) => {
          b.skirmish = false
          for (const f of b.fighters) if (f.alive) b.hold(f, 30)
          const r = rosh(b)
          b.fx(roshanFx.death, r.pos, { seconds: 7 })
          soundAtPoint(r.pos, roshanSound.death)
        }),
        { at: 0.4, say: 'roshan_fallen' },
      ],
    },
    {
      label: 'the aegis',
      shot: around(aegisAt, { bearing: 180, back: 240, height: 70, aim: 20, spin: 3, fov: 50 }),
      move: { seconds: 1.6, path: 'line', ease: 'inOut' },
      hold: 2.6,
      cues: [
        act(-1.6, (b) => {
          const r = rosh(b)
          // In front of him, in the open (he may have turned to face a wall).
          const at = standSpot(onFloor(add(r.pos, scale(yawVector(r.yaw), roshanSize + 90))), { radius: 30, height: 40 }, { search: 160, level: r.pos.z, tolerance: 40, within: r.pos })
          aegis = { at }
          aegis.prop = b.prop(aegisModel, up(at, 8), r.yaw + 180, { scale: 1.6 })
          aegis.glow = b.fx(roshanFx.aegisDropped, at)
          b.fx(roshanFx.spotlight, at, { seconds: 6 })
        }),
      ],
    },
    {
      label: 'immortality',
      // Invoker where he is now and the Aegis, both in frame, closing in as he walks to it.
      shot: fit(
        (scene) => {
          const inv = battle?.fighter(a1)
          return [up(aegisAt(scene), 30), ...(inv?.alive ? [inv.chest()] : [])]
        },
        { bearing: 210, spin: 4, pitch: 18, fov: 55, near: 260, far: 900, room: 0.55 },
      ),
      move: { seconds: 1.4, path: 'orbit' },
      hold: 5.4,
      cues: [
        act(0, (b) => {
          const inv = b.fighter(a1)
          if (!inv || !aegis) return
          inv.busyUntil = 0
          const spot = aegis.at
          // A walk, not a run, there in about two seconds (he takes it before his line at 2.4).
          const to = add(spot, scale(flat(sub(inv.pos, spot)), 40))
          const walk = b.walk(inv, to, Math.max(240, distance(inv.pos, to) / 2.0))
          log(`[cinema] roshan: ${a1} walks to the Aegis from ${Math.round(inv.pos.x)},${Math.round(inv.pos.y)}: ${walk.toFixed(1)} s, ends ${Math.round(distance(inv.walk?.to ?? inv.pos, spot))} from it${walk > 2.3 ? ' (after his line)' : ''}`)
          b.later(walk + 0.1, () => {
            aegis?.prop?.remove()
            aegis?.glow?.remove(true)
            b.fx(roshanFx.aegisBurst, inv.pos, { seconds: 4 })
            sound(inv.entity, roshanSound.reincarnate)
            b.hold(inv, 30)
          })
        }),
        { at: 2.4, say: 'invoker_immortality', who: a1 },
      ],
    },
  ]

  function victory(): Beat {
    const k = pickLine(voices[heroOf(a2)]?.kill, 3.5)
    const cues: Cue[] = [
      act(-0.2, (b, hand) => {
        const toward = add(sideAt(hand.scene, 'a'), scale(yawVector(hand.scene.stage.yaw + 200), 600))
        for (const s of a) {
          const f = b.fighter(s)
          if (f) b.victory(f, toward)
        }
      }),
      { at: 0.5, title: true, text: 'Radiant Victory', subtitle: `${name(a1)} holds the Aegis of the Immortal` },
    ]
    if (k) cues.push({ at: 0.8, voice: k, who: a2 })
    return {
      label: 'victory',
      // The Radiant still standing, rising and drifting round.
      shot: fit(() => inFight('a'), { bearing: 200, spin: 5, pitch: 10, rise: 2, fov: 60, near: 380, far: 1000, room: 0.6 }),
      move: { seconds: 2.0, path: 'orbit' },
      hold: 0.8 + (k?.seconds ?? 1.5) + 3.0,
      cues,
    }
  }

  const beats: Beat[] = [
    // The pit from high on its south side: Roshan alone, rising from his spawn.
    {
      label: 'the pit',
      shot: wide({ bearing: 200, distance: 820, height: 330, spin: 2.5, aim: 90, fov: 70 }),
      move: { seconds: 0 },
      hold: 3.2,
      cues: [
        act(0, (b) => {
          const r = rosh(b)
          b.fx(roshanFx.spawn, r.pos, { seconds: 4 })
          sound(r.entity, roshanSound.grunt)
        }),
        { at: 0.6, title: true },
        { at: 3.0, title: false },
      ],
    },
    // Roshan's face; he roars.
    {
      label: 'roshan roars',
      shot: portrait('rosh', { distance: 360, closest: 290, push: 10, side: 18, low: 45, fov: 55 }),
      move: { seconds: 1.8, path: 'line', ease: 'inOut' },
      hold: 2.6,
      cues: [
        act(0.2, (b) => {
          const r = rosh(b)
          r.puppet?.play('roar', 1.833, b.time)
          b.later(0.5, () => {
            b.fx(roshanFx.roar, r.pos, { parent: r.entity, seconds: 3 })
            sound(r.entity, roshanSound.roar)
          })
        }),
      ],
    },
    ...intro,
    {
      label: 'versus',
      shot: battleShot,
      move: { seconds: 2.2, path: 'line', ease: 'inOut' },
      hold: 2.2,
      cues: [
        { at: -0.3, title: true, text: 'Radiant vs Roshan', subtitle: radiant.map((h) => h.name).join('  ·  ') },
        { at: 2.0, title: false },
      ],
    },
    ...fight.map(([label, hold, cues]): Beat => ({ label, shot: battleShot, move: { seconds: 0, path: 'cut' }, hold, cues })),
    ambush,
    ...turn.map(([label, hold, cues], i): Beat => ({ label, shot: battleShot, move: { seconds: i === 0 ? 0.6 : 0, path: i === 0 ? 'orbit' : 'cut' }, hold, cues })),
    ...finale,
    victory(),
  ]

  // The log: each beat's end, where every Radiant hero stands and whether
  // the beat's own camera (before framing.ts) sees them (cinematest roshan).
  const where = (label: string, shot: Shot, hold: number): Cue => ({
    at: Math.max(0.1, hold - 0.05),
    act: (hand) => {
      if (!battle) return
      const eye = shot(hand.scene, hold).eye
      const r = battle.fighter('rosh')
      const ps = a.map((s) => battle?.fighter(s)).filter((f): f is Fighter => f !== undefined).map((f) => {
        const seen = sees(eye, up(f.pos, f.spec.height)) ? '' : ' hidden'
        return `${f.slot} ${Math.round(f.pos.x)},${Math.round(f.pos.y)},${Math.round(f.pos.z)} ${r ? Math.round(distance(f.pos, r.pos)) : '-'} off${seen}`
      })
      log(`[cinema] roshan beat '${label}': ${ps.join(' | ')}`)
    },
  })
  const logged = beats.map((bt): Beat => ({ ...bt, cues: [...(bt.cues ?? []), where(bt.label, bt.shot, bt.hold)] }))

  return {
    id: 'roshan',
    title: 'Roshan',
    subtitle: 'The Aegis of the Immortal',
    stage: pitStage,
    cast,
    marks: (stage) => {
      const marks = layout(stage, a, d)
      battle = new Battle(specs, marks)
      return marks
    },
    beats: logged,
    ends: true,
    preroll: { move: { seconds: 3.2, path: 'line' }, hold: 4 },
    leave: { seconds: 3, path: 'orbit' },
    frame: (hand) => {
      if (!battle) return
      battle.frame(hand)
      // The Dire wait unseen at the far side of the pit until the ambush.
      if (!hidden && battle.fighter('rosh')?.puppet) {
        hidden = true
        for (const s of d) {
          const f = battle.fighter(s)
          if (!f) continue
          battle.fade(f, 0)
          battle.hold(f, 1e6)
        }
      }
    },
    end: () => {
      battle?.end()
      battle = undefined
      aegis = undefined
      hidden = false
    },
  }
}

/** layout: Roshan in the middle facing the pit's south mouth, the Radiant in a line there, the Dire out of sight behind him. */
function layout(stage: Stage, a: readonly string[], d: readonly string[]): Map<string, Mark> {
  const fwd = yawVector(stage.yaw)
  const right = yawVector(stage.yaw - 90)
  const marks = new Map<string, Mark>()
  // Each in the open on the pit's floor, not in its walls (core/nav.ts).
  const floor = onFloor(stage.center).z
  // within: the pit's middle, so no mark lands in a nook behind its walls.
  const middle = { ...stage.center, z: floor }
  const open = (v: Vector, radius = 0) => standSpot(onFloor(v), radius ? { ...bodyOf(roshanHeight), radius } : bodyOf(), { search: 140, level: floor, tolerance: 40, within: middle })
  marks.set('rosh', { at: open(add(stage.center, scale(fwd, 120)), 56), yaw: stage.yaw + 180 })
  // The pit's floor is an octagon about 1300 across; its south mouth narrows
  // to x -320..440 at y -480, and a waist-high block stands at x ±100, y -380
  // (modlock dev --no-game -- cinematest roshan, the survey in NOTES.md). The
  // Radiant stand in a line just inside the mouth, either side of the block.
  const across = [-280, -150, 160, 300]
  a.forEach((s, i) => {
    const k = i - (a.length - 1) / 2
    const x = across[i] ?? k * 150
    marks.set(s, { at: open(add(stage.center, add(scale(fwd, -455 - (Math.abs(k) > 1 ? 20 : 0)), scale(right, x)))), yaw: stage.yaw })
  })
  // The Dire wait unseen inside the north end, behind Roshan.
  d.forEach((s, i) => {
    marks.set(s, { at: open(add(stage.center, add(scale(fwd, 560), scale(right, (i ? 1 : -1) * 150)))), yaw: stage.yaw + 180 })
  })
  return marks
}
