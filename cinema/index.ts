// The cinema: /cinema plays a clip (a short film made in game), /cinema off
// returns to play. Clips are listed here by id; the first is the default.
//
//   clip.ts      what a clip is made of (stage, cast, beats, cues)
//   director.ts  plays a clip on the player's camera
//   shots.ts     shared shots (portrait, wide) and layouts (ellipse)
//   stage.ts     stages and the floor survey
//   overlay.tsx  letterbox, name cards, subtitles, title
//   lines.json   the voice lines clips use (scripts/voice.mjs builds them)
//   clips/       one file per clip
//   showcase.ts  /cinema <hero>: a clip made for any hero, filmed where the player stands
//   epic.ts      /cinema epic <4 heroes>: introductions, then a staged 2v2 battle
//   battle.ts    the battle: puppets that walk, attack, cast, react and fall
//   moves.ts     each hero's battle spells (Dota particles and sounds)
//   photo.ts     /cinema photo: every hero on the bridge for a group photo, DOTALOCK above
//   roshan.ts    /cinema roshan: Invoker and three more against Roshan in his pit, a Dire ambush, the Aegis
import type { Clip } from './clip'
import { dotalock } from './clips/dotalock'

export const clips: readonly Clip[] = [dotalock]

export function clipById(id: string): Clip | undefined {
  return clips.find((c) => c.id === id)
}

export { cinemaAnchor, cinemaFrame, cinemaOverlay, endAllTakes, filming, type Hooks, startCinema, stopCinema } from './director'
export { showcaseClip } from './showcase'
export { battleSpots, type EpicHero, epicClip, fights } from './epic'
export { CinemaScreen } from './overlay'
export { groupPhotoClip, type PhotoHero } from './photo'
export { roshanClip } from './roshan'
