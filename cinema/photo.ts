// /cinema photo (also /photo, /group photo): the group photo. Every hero with
// a Dota model stands on the mid bridge in staggered rows, tallest at the
// back and Invoker front and centre, all facing the camera. They strike
// poses in turn (victories, taunts, hero-select loadouts) while the camera
// sways slowly from side to side, and DOTALOCK stays across the top of the
// picture until /cinema off.
//
// The bridge's deck runs east-west and is about 400 wide (NOTES.md, Cinema),
// so the group spreads along the bridge and its rows go across the deck. The
// camera hangs off the bridge's side, as the battle's does, but lower.
import { log, type Vector } from 'modlock'

import { floorAt } from '../core/aim'
import { add, forward, scale, sub } from '../core/math'
import { bodyOf, standSpot } from '../core/nav'
import { dotaModels, type DotaModelName } from '../core/models.gen'
import { dotaPuppet } from '../core/puppet'
import type { CastMember, Clip, Shot, Stagehand } from './clip'
import { bridge } from './clips/dotalock'
import { ease } from './shot'
import { faceHeights } from './showcase'
import type { Mark, Stage } from './stage'

export interface PhotoHero {
  readonly id: string
  readonly name: string
  readonly model: DotaModelName
}

const up = (v: Vector, z: number): Vector => ({ ...v, z: v.z + z })
const yawVector = (yaw: number): Vector => forward({ pitch: 0, yaw, roll: 0 })

/** The camera's place at rest: back off the bridge's side, up, and how wide it sees. */
// At 800 back and 300 up the deck's parapet stays below the front row's
// feet, and aiming 140 up puts the group in the lower half of the picture,
// under the title (heads about mid-screen, feet about three quarters down).
const camera = { back: 800, height: 300, aim: 140, fov: 62 }
/** The sway: how far the camera drifts each way along the bridge, and one full sway in seconds. */
const sway = { reach: 240, seconds: 22 }
/** The rows: at most this many a row, this far apart along the bridge and across the deck. */
const rows = { most: 9, spacing: 82, gap: 78 }

/** toCamera is the direction from the group to the camera at rest. */
const toCamera = (stage: Stage): Vector => yawVector(stage.yaw + 180)
/** along is the direction along the bridge (left to right in the picture). */
const along = (stage: Stage): Vector => yawVector(stage.yaw + 90)

/**
 * pan is the photo's one shot: the camera off the bridge's side, swaying
 * along it and back on a slow sine that grows in from rest (so the cut from
 * the preroll's still frame doesn't jolt), while it keeps looking at the group.
 */
function pan(): Shot {
  return (scene, held) => {
    const c = scene.stage.center
    const grow = ease(Math.min(1, held / 6))
    const drift = Math.sin((2 * Math.PI * held) / sway.seconds) * sway.reach * grow
    const breathe = Math.sin((2 * Math.PI * held) / 37) * 40 * grow
    const side = along(scene.stage)
    const eye = up(add(add(c, scale(toCamera(scene.stage), camera.back + breathe)), scale(side, drift)), camera.height)
    // The look barely follows, so the camera turns about the group and keeps it framed.
    return { eye, look: up(add(c, scale(side, drift * 0.15)), camera.aim), fov: camera.fov }
  }
}

/**
 * rowCounts splits n heroes into rows like a class photo: a pyramid, each
 * row one longer than the one in front, the front row odd so its first hero
 * stands dead centre. Heroes left over go to the back rows.
 */
function rowCounts(n: number): number[] {
  const count = Math.max(1, Math.ceil(n / rows.most))
  let front = Math.max(1, Math.floor((n - (count * (count - 1)) / 2) / count))
  if (front % 2 === 0 && front > 1) front--
  const counts = Array.from({ length: count }, (_, r) => front + r)
  for (let left = n - counts.reduce((a, b) => a + b, 0), r = count - 1; left > 0; left--, r = r > 0 ? r - 1 : count - 1) counts[r]++
  return counts
}

/**
 * place stands the cast in rows facing the camera: the order given is front
 * row first, centre out (the first hero front and centre). Each row is
 * staggered from the one in front (half a place across when their lengths
 * would line them up), so every face shows between the heads in front.
 */
function place(stage: Stage, cast: readonly CastMember[]): ReadonlyMap<string, Mark> {
  const marks = new Map<string, Mark>()
  const counts = rowCounts(cast.length)
  const side = along(stage)
  const back = scale(toCamera(stage), -1)
  const lens = add(stage.center, scale(toCamera(stage), camera.back))
  let next = 0
  let phase = -1
  counts.forEach((count, r) => {
    const depth = (r - (counts.length - 1) / 2) * rows.gap
    // A row's places sit on whole or half spacings by its length; shift it half a place if that matches the row in front.
    const own = ((count - 1) / 2) % 1
    const shift = own === phase ? 0.5 : 0
    phase = (own + shift) % 1
    // Centre out: 0, -1, +1, -2, +2 ... so the first in a row stands in its middle.
    const offsets = Array.from({ length: count }, (_, i) => i - (count - 1) / 2).sort((a, b) => Math.abs(a) - Math.abs(b) || a - b)
    for (const offset of offsets) {
      const c = cast[next++]
      const spot = add(add(stage.center, scale(back, depth)), scale(side, (offset + shift) * rows.spacing))
      // A nudge into the open if the spot is in the railing (small, so the rows keep their shape).
      const at = standSpot(floorAt(up(spot, 0), 160, 300) ?? spot, bodyOf(c.height), { search: 45, level: stage.center.z, tolerance: 70 })
      const d = sub(lens, at)
      marks.set(c.id, { at, yaw: (Math.atan2(d.y, d.x) * 180) / Math.PI })
    }
  })
  return marks
}

/** Cosmetic sets' sequences (other weapons, effigies, event versions) that the plain model may not suit. */
const cosmetic =
  /effigy|statue|spawn|postgame|facial|turn|gallop|debug|dashboard|portrait|preview|arcana|dualwield|20\d\d|ti\d|fall20|winter|quartero|apostle|trapper|dendi|harpoon|override|versus|screeauk|fowl|injured|fighting|run|bonkers|tree|t98|_mh$|_start$|^(slasher|basher|terror|spike|md|hh|dplus|ahpuck|bonkers|suffer|immosh|npd|owl|mr|nord|mgc|faes|cc|ftp)_/i

/** poses are a hero's sequences worth a photo: its victory first, then taunts and loadouts. */
function posesOf(model: DotaModelName): string[] {
  const all = (dotaModels[model] as { sequences: readonly string[] }).sequences
  const fit = all.filter((s) => /victory|taunt|loadout|idle_rare|showoff/i.test(s) && !cosmetic.test(s) && !/_loop$|_end$/.test(s))
  const victory = fit.filter((s) => /victory/i.test(s))
  return [...victory, ...fit.filter((s) => !/victory/i.test(s))].slice(0, 4)
}

/** groupPhotoClip stands every given hero for the photo. */
export function groupPhotoClip(heroes: readonly PhotoHero[]): Clip {
  const height = (h: PhotoHero) => faceHeights[h.id] ?? 60
  // Tallest at the back: the order is front row first, so shortest first; Invoker leads.
  const ordered = [...heroes].sort((a, b) => (a.id === 'invoker' ? -1 : b.id === 'invoker' ? 1 : height(a) - height(b)))
  const cast: CastMember[] = ordered.map((h) => ({ id: h.id, name: h.name, model: h.model, look: dotaPuppet(h.model), height: height(h) }))
  const poses = new Map(ordered.map((h) => [h.id, posesOf(h.model)]))
  const posing = ordered.filter((h) => (poses.get(h.id)?.length ?? 0) > 0).map((h) => h.id)
  log('[cinema] photo poses:', ordered.map((h) => `${h.id} ${poses.get(h.id)?.join('/') || '(idle only)'}`).join(', '))

  // Each hero strikes its victory as the title comes up, a few at a time;
  // after that, one hero every couple of seconds strikes a pose, never the
  // same one twice running.
  let due: { who: string; at: number }[] = []
  let nextPose = Infinity
  let last = ''
  const strike = (hand: Stagehand, who: string, which: number) => {
    const list = poses.get(who) ?? []
    const seq = list[which % Math.max(1, list.length)]
    if (seq) hand.puppets.get(who)?.play(seq, 4, hand.now)
  }

  return {
    id: 'photo',
    title: 'Dotalock',
    titlePlace: 'top',
    stage: bridge,
    cast,
    marks: place,
    beats: [
      {
        label: 'group photo',
        shot: pan(),
        move: { seconds: 0 },
        hold: Infinity,
        cues: [
          { at: 0.3, title: true },
          {
            at: 0.2,
            act: (hand) => {
              due = posing.map((who, i) => ({ who, at: hand.now + (i % 5) * 0.35 + Math.floor(i / 5) * 0.15 }))
              nextPose = hand.now + 6
            },
          },
        ],
      },
    ],
    preroll: { move: { seconds: 3.5, path: 'line' }, hold: 3 },
    leave: { seconds: 2.6, path: 'line' },
    frame(hand) {
      for (const d of due.filter((d) => hand.now >= d.at)) strike(hand, d.who, 0)
      due = due.filter((d) => hand.now < d.at)
      if (hand.now < nextPose || !posing.length) return
      const choices = posing.filter((id) => id !== last)
      const who = choices[Math.floor(Math.random() * choices.length)] ?? posing[0]
      last = who
      strike(hand, who, Math.floor(Math.random() * 4))
      nextPose = hand.now + 1.6 + Math.random() * 1.4
    },
    end() {
      due = []
      nextPose = Infinity
    },
  }
}
