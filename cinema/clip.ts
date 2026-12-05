// What a cinema clip is made of. A clip is data: a stage, a cast that
// stands on it, and a timeline of beats. Each beat moves the camera to a
// shot, holds it, and fires cues (voice lines, animations, captions, the
// title) at times inside it. The director (director.ts) plays any clip; a
// new clip is a new file in cinema/clips/ added to cinema/index.ts.
//
// Times are seconds. A beat's cue times count from when the camera arrives
// (after `move`), and may be negative to start during the move.
import type { Vector } from 'modlock'

import type { DotaModelName } from '../core/models.gen'
import type { Puppet } from '../core/puppet'
import type { PuppetOptions } from '../core/puppet'
import type { VoiceLine } from '../core/voice.gen'
import type { CinemaLineId } from './lines.gen'
import type { Ease, Path, Pose } from './shot'
import type { Mark, Stage } from './stage'

/** CastMember is one hero on the stage: a Dota model posed as a prop. */
export interface CastMember {
  /** id names it in shots and cues (usually the hero id). */
  readonly id: string
  /** name is shown on its name card. */
  readonly name: string
  readonly model: DotaModelName
  readonly look: PuppetOptions
  /** height is about where its face is above its feet, for framing. */
  readonly height: number
}

/** Scene is a clip on its stage: the marks the cast stands on, by id. */
export interface Scene {
  readonly stage: Stage
  readonly marks: ReadonlyMap<string, Mark>
  readonly cast: ReadonlyMap<string, CastMember>
}

/**
 * Shot frames the camera. held is how long the camera has held it, so a shot
 * can drift (a slow push in, a slow orbit) for as long as the beat lasts,
 * even forever on the last beat.
 */
export type Shot = (scene: Scene, held: number) => Pose

/** Cue is something that happens at a time in a beat. */
export type Cue =
  /** say plays a cinema line (cinema/lines.json) as narration, with its subtitle; who gestures. */
  | { readonly at: number; readonly say: CinemaLineId; readonly who?: string; readonly gesture?: string }
  /** voice plays one of a hero's own lines (core/voice.gen.ts) from who's model, with its subtitle. */
  | { readonly at: number; readonly voice: VoiceLine; readonly who: string }
  /** gesture plays one of a cast member's sequences once, back to its idle after. */
  | { readonly at: number; readonly gesture: string; readonly who: string }
  /** card shows a cast member's name card (lower third) for seconds. */
  | { readonly at: number; readonly card: string; readonly seconds: number }
  /**
   * title shows the clip's title until the clip ends (true), or hides it
   * (false). text and subtitle show other words in its place (a versus card).
   */
  | { readonly at: number; readonly title: boolean; readonly text?: string; readonly subtitle?: string }
  /** act runs code on the stage: a clip that does more than speak and gesture (a battle). */
  | { readonly at: number; readonly act: (hand: Stagehand) => void }

/** Stagehand is what a clip's own code gets: the scene, the cast's models, the time, a voice. */
export interface Stagehand {
  readonly scene: Scene
  /** puppets are the cast's models by cast id (one that failed to spawn is missing). */
  readonly puppets: ReadonlyMap<string, Puppet>
  readonly now: number
  /** voice plays a hero's line from entity, with its subtitle. */
  voice(line: VoiceLine, from: number | undefined): void
}

export interface Move {
  readonly seconds: number
  readonly path?: Path
  readonly ease?: Ease
}

export interface Beat {
  /** label names the beat in the log. */
  readonly label: string
  readonly shot: Shot
  /** move is how the camera gets to the shot from wherever it was. */
  readonly move: Move
  /** hold is how long the camera stays once there; Infinity keeps the last beat until /cinema off. */
  readonly hold: number
  readonly cues?: readonly Cue[]
}

export interface Clip {
  readonly id: string
  readonly title: string
  /** subtitle is the small line under the title. */
  readonly subtitle?: string
  /**
   * titlePlace 'top' sets the title across the top of the picture, framed
   * and slowly glowing (the group photo), instead of across the middle.
   */
  readonly titlePlace?: 'top'
  /** stage finds where to film (the player may override it with /cinema <clip> here). */
  readonly stage: () => Stage
  /** here films it where the player stands, always (a hero showcase). */
  readonly here?: boolean
  /**
   * becomes names the cast member the player turns into (a showcase): if its
   * mark isn't where the player stood (moved into the open), the player's
   * hidden hero and the way home move there, so the camera flies back into
   * the hero it showed.
   */
  readonly becomes?: string
  /** ends flies back to the player by itself once the last beat's hold is over. */
  readonly ends?: boolean
  readonly cast: readonly CastMember[]
  /** marks stands the cast on the stage. */
  readonly marks: (stage: Stage, cast: readonly CastMember[]) => ReadonlyMap<string, Mark>
  readonly beats: readonly Beat[]
  /**
   * preroll is how the camera gets from the player's view to the first shot,
   * where it then waits still (the hold, which /cinema <seconds> changes)
   * before the clip starts: time to start recording on a steady frame.
   */
  readonly preroll: { readonly move: Move; readonly hold: number }
  /** leave is how the camera returns to the player at /cinema off. */
  readonly leave: Move
  /** frame runs every frame of the take, flight home included (a clip's own moving parts). */
  readonly frame?: (hand: Stagehand) => void
  /** end runs as the take ends, however it ends: take away what the clip made. */
  readonly end?: () => void
}

/** at is a point above a cast member's feet (its face at height). */
export function faceOf(scene: Scene, who: string, up?: number): Vector {
  const m = scene.marks.get(who)
  const c = scene.cast.get(who)
  if (!m) return scene.stage.center
  return { x: m.at.x, y: m.at.y, z: m.at.z + (up ?? c?.height ?? 60) }
}
