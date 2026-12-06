// A hero showcase: /cinema <hero> cuts at once to that hero, standing where
// the player stands, facing the way they face. The camera circles them
// through a few beats, each with a gesture and one of their Dota voice
// lines, then flies back into the player's own view, and the player is now
// that hero (main.ts switches it while the camera is away).
//
// Earth Spirit has a script written by hand (`scripts`); any other hero gets
// one built from its catalogue sequences (core/models.gen.ts: spawn, casts,
// attacks) and its voice lines (core/voice.gen.ts: spawn, ability, kill).
import type { Vector } from 'modlock'

import { floorAt } from '../core/aim'
import { add, forward, scale } from '../core/math'
import { bodyOf, standSpot } from '../core/nav'
import { dotaModels, type DotaModelName } from '../core/models.gen'
import { dotaPuppet } from '../core/puppet'
import { greetings, type VoiceLine, voices } from '../core/voice.gen'
import type { Beat, CastMember, Clip, Cue, Scene, Shot } from './clip'
import { faceOf } from './clip'
import type { Mark, Stage } from './stage'

/** ShowcaseHero is what a showcase needs to know of a hero. */
export interface ShowcaseHero {
  readonly id: string
  readonly name: string
  readonly model: DotaModelName
}

/** Moment is one beat of a showcase: where the camera goes, a gesture, a line. */
interface Moment {
  readonly label: string
  readonly shot: Shot
  /** gesture is a model sequence played once as the camera arrives. */
  readonly gesture?: string
  /** say is a voice line, `at` seconds after the camera arrives. */
  readonly say?: VoiceLine
  readonly at?: number
  /** after is how long the shot holds once the line ends. */
  readonly after?: number
}

const up = (z: number) => ({ x: 0, y: 0, z })

export interface FigureOptions {
  /** side is how far round from the hero's front the camera stands, in degrees. */
  readonly side?: number
  readonly distance?: number
  /** eye is the camera's height above the hero's feet; look the point it looks at. */
  readonly eye?: number
  readonly look?: number
  readonly fov?: number
  /** spin circles the camera this many degrees a second while held. */
  readonly spin?: number
}

/** figure frames the whole hero from in front, drifting round them while held. */
export function figure(who: string, o: FigureOptions = {}): Shot {
  const { side = 20, distance = 230, eye = 45, look = 40, fov = 55, spin = 2.5 } = o
  return (scene: Scene, held: number) => {
    const m = scene.marks.get(who)
    const feet = m?.at ?? scene.stage.center
    const yaw = (m?.yaw ?? scene.stage.yaw) + side + spin * held
    const at = add(feet, scale(forward({ pitch: 0, yaw, roll: 0 }), distance))
    return { eye: add(at, up(eye)), look: add(feet, up(look)), fov }
  }
}

/** close frames the face, pushing in slowly while held. */
function close(who: string, side = 12, distance = 150): Shot {
  return (scene: Scene, held: number) => {
    const m = scene.marks.get(who)
    const face = faceOf(scene, who)
    const d = Math.max(100, distance - 8 * held)
    const at = add(face, scale(forward({ pitch: 0, yaw: (m?.yaw ?? 0) + side, roll: 0 }), d))
    return { eye: add(at, up(-8)), look: face, fov: 48 }
  }
}

function line(hero: string, group: string, text?: string): VoiceLine | undefined {
  const lines = (group === 'spawn' ? greetings[hero] : voices[hero]?.[group]) ?? []
  return (text ? lines.find((l) => l.text === text) : undefined) ?? lines[0]
}

/**
 * faceHeights are each hero's face above its feet at Dota scale, for framing.
 * The first five were measured for DOTALOCK (cinema/clips/dotalock.ts); the
 * rest are estimates from the models' proportions (2026-12-02), not yet seen.
 */
export const faceHeights: Readonly<Record<string, number>> = {
  juggernaut: 50,
  earth_spirit: 56,
  furion: 64,
  invoker: 68,
  puck: 58,
  crystal_maiden: 58,
  sniper: 42,
  pudge: 66,
  tiny: 115,
  ancient_apparition: 90,
  brewmaster: 58,
  necrolyte: 64,
  legion_commander: 60,
  bristleback: 52,
  lion: 62,
  axe: 64,
  witchdoctor: 60,
  marci: 50,
  arc_warden: 60,
  abaddon: 92,
  alchemist: 100,
  antimage: 58,
  bane: 62,
  batrider: 84,
  beastmaster: 64,
  blood_seeker: 62,
  bounty_hunter: 50,
  broodmother: 56,
  centaur: 105,
  chaos_knight: 96,
  chen: 90,
  meepo: 52,
  lina: 62,
  zuus: 66,
  tidehunter: 80,
  dark_seer: 66,
  rattletrap: 62,
  clinkz: 58,
  dark_willow: 56,
}

/** scripts are showcases written by hand, by hero id. */
const scripts: Readonly<Record<string, (id: string) => Moment[]>> = {
  earth_spirit: (id) => [
    // He rises out of the ground and names himself.
    { label: 'arrive', shot: figure(id, { side: 25, distance: 230, eye: 40, look: 42 }), gesture: 'spawn_anim', say: line(id, 'spawn', 'Earth Spirit!'), at: 0.7, after: 1.2 },
    // Low, from his other side: the staff comes down.
    {
      label: 'smash',
      shot: figure(id, { side: -40, distance: 200, eye: 15, look: 48, fov: 60, spin: -3 }),
      gesture: 'ability_01_staff_smash_anim',
      say: line(id, 'bouldersmash', 'Boulder smash!'),
      at: 0.35,
      after: 1.0,
    },
    // Wider, round to his right: the staff work.
    {
      label: 'staff',
      shot: figure(id, { side: 60, distance: 270, eye: 70, look: 38, fov: 55 }),
      gesture: 'idle_staff_rare_nunchucks_anim',
      say: line(id, 'spawn', 'The terrestrial sphere imbues my spirit.'),
      at: 0.4,
      after: 0.9,
    },
    // His face, as the player becomes him.
    { label: 'legend', shot: close(id), gesture: 'victory_idle_anim', say: line(id, 'spawn', 'And so my legend begins.'), at: 0.3, after: 1.0 },
  ],
}

/** generic builds a showcase from the catalogue and the voice lines, for heroes without a script. */
function generic(id: string, model: DotaModelName): Moment[] {
  const m = dotaModels[model] as { spawn?: string; casts?: readonly (string | null)[]; attacks?: readonly string[]; sequences?: readonly string[] }
  const groups = Object.keys(voices[id] ?? {})
  const ability = groups.find((g) => !['cast', 'kill', 'death', 'respawn'].includes(g))
  const cast = m.casts?.find((c): c is string => !!c)
  const victory = m.sequences?.find((s) => /victory/.test(s))
  return [
    { label: 'arrive', shot: figure(id, { side: 25 }), gesture: m.spawn, say: line(id, 'spawn'), at: 0.6, after: 1.1 },
    { label: 'ability', shot: figure(id, { side: -40, distance: 200, eye: 15, look: 48, fov: 60, spin: -3 }), gesture: cast, say: ability ? line(id, ability) : undefined, at: 0.35, after: 1.0 },
    { label: 'attack', shot: figure(id, { side: 60, distance: 270, eye: 70, look: 38 }), gesture: m.attacks?.[1] ?? m.attacks?.[0], say: line(id, 'kill'), at: 0.4, after: 0.9 },
    { label: 'close', shot: close(id), gesture: victory, say: line(id, 'respawn') ?? greetings[id]?.[1], at: 0.3, after: 1.0 },
  ]
}

/**
 * showcaseSpot is where the hero stands for its showcase: where the player
 * stood if there is room for its body there and every shot's eye sees its
 * face, else the nearest spot (within 320, on about the same floor) that
 * is. A big hero beside a wall stood half in it, and the camera's circle
 * round it went behind buildings (2026-12-04).
 */
function showcaseSpot(stage: Stage, member: CastMember, beats: readonly Beat[]): Vector {
  const want = floorAt(stage.center, 64, 400) ?? stage.center
  const cast = new Map([[member.id, member]])
  const views = (feet: Vector) => {
    const scene: Scene = { stage, marks: new Map<string, Mark>([[member.id, { at: feet, yaw: stage.yaw }]]), cast }
    return beats.map((b) => b.shot(scene, 0).eye)
  }
  return standSpot(want, bodyOf(member.height), { search: 320, level: want.z, tolerance: 90, views, face: member.height })
}

/**
 * showcaseClip is the clip for hero, filmed where the player stands: stage
 * gives the spot (the floor under the player) and the way they face.
 */
export function showcaseClip(hero: ShowcaseHero): Clip {
  const member: CastMember = { id: hero.id, name: hero.name, model: hero.model, look: dotaPuppet(hero.model), height: faceHeights[hero.id] ?? 60 }
  const moments = (scripts[hero.id] ?? ((id: string) => generic(id, hero.model)))(hero.id)
  const beats: Beat[] = moments.map((mo, i) => {
    const at = mo.at ?? 0.3
    const cues: Cue[] = []
    if (mo.gesture) cues.push({ at: 0, gesture: mo.gesture, who: hero.id })
    if (mo.say) cues.push({ at, voice: mo.say, who: hero.id })
    // The name card with the first line.
    if (i === 0) cues.push({ at: Math.max(0, at - 0.3), card: hero.id, seconds: at + (mo.say?.seconds ?? 1.5) + 1 })
    return {
      label: mo.label,
      shot: mo.shot,
      // The first shot is where the camera opens (a cut); the rest swing round him.
      move: i === 0 ? { seconds: 0, path: 'cut' as const } : { seconds: 1.8, path: 'orbit' as const },
      hold: at + (mo.say?.seconds ?? 1.5) + (mo.after ?? 1),
      cues,
    }
  })
  return {
    id: `showcase_${hero.id}`,
    title: hero.name,
    stage: () => {
      throw new Error('a showcase is filmed where the player stands')
    },
    here: true,
    becomes: hero.id,
    cast: [member],
    marks: (stage: Stage) => new Map<string, Mark>([[hero.id, { at: showcaseSpot(stage, member, beats), yaw: stage.yaw }]]),
    beats,
    ends: true,
    preroll: { move: { seconds: 0, path: 'cut' }, hold: 0 },
    leave: { seconds: 3, path: 'orbit' },
  }
}
