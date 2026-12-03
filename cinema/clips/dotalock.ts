// DOTALOCK: five Dota heroes stand in a ring on the bridge over mid lane.
// The camera swoops in from the player's view, circles the ring stopping on
// each hero as he names himself, then rises over them for the title.
//
// The bridge (2026-12-01 survey, `modlock dev --no-game -- survey`): a deck
// about 400 wide runs east-west across mid at y 0, arching to z ~654 at mid
// lane (x -166) over the lane at z 248. The ring is long along the bridge.
import { floorAt } from '../../core/aim'
import { dotaPuppet } from '../../core/puppet'
import type { Beat, CastMember, Clip, Cue } from '../clip'
import { cinemaLines, type CinemaLineId } from '../lines.gen'
import { ellipse, portrait, wide } from '../shots'
import type { Stage } from '../stage'

/** heights are each model's face above its feet at Dota scale (0.4 of its bounds' top, less the hair). */
const cast: CastMember[] = [
  { id: 'juggernaut', name: 'Juggernaut', model: 'juggernaut', look: dotaPuppet('juggernaut'), height: 50 },
  { id: 'earth_spirit', name: 'Earth Spirit', model: 'earth_spirit', look: dotaPuppet('earth_spirit'), height: 56 },
  { id: 'furion', name: "Nature's Prophet", model: 'furion', look: dotaPuppet('furion'), height: 64 },
  { id: 'invoker', name: 'Invoker', model: 'invoker', look: dotaPuppet('invoker'), height: 68 },
  { id: 'puck', name: 'Puck', model: 'puck', look: dotaPuppet('puck'), height: 58 },
]

/** bridge is the stage on the bridge over mid lane. */
export function bridge(): Stage {
  const guess = { x: -166, y: 0, z: 654 }
  return { center: floorAt(guess, 150, 300) ?? guess, yaw: 90 }
}

const line = (id: CinemaLineId) => cinemaLines[id].seconds

/**
 * introduce is one hero's beat: the camera swings round the ring to him, he
 * says his line with a gesture, and his name card comes up as he says his name.
 */
function introduce(who: string, say: CinemaLineId, gesture: string, cardAt: number, extra: readonly Cue[] = [], tail = 1.1): Beat {
  const at = 0.15
  const ends = Math.max(at + line(say), ...extra.map((c) => ('say' in c ? c.at + line(c.say) : c.at)))
  return {
    label: who,
    shot: portrait(who),
    move: { seconds: 2.1, path: 'orbit' },
    hold: ends + tail,
    cues: [{ at, say, who, gesture }, { at: cardAt, card: who, seconds: ends - cardAt + tail + 0.6 }, ...extra],
  }
}

const carlAt = 0.15 + line('invoker_name') + 0.35

export const dotalock: Clip = {
  id: 'dotalock',
  title: 'Dotalock',
  subtitle: 'Dota heroes in Deadlock',
  stage: bridge,
  cast,
  marks: ellipse(190, 115),
  beats: [
    // A high wide look at the ring (the preroll flies here from the player's view and waits).
    { label: 'establishing', shot: wide({ bearing: 180, distance: 560, height: 330 }), move: { seconds: 0 }, hold: 2.2 },
    introduce('juggernaut', 'jugg_intro', 'attack_showoff', 0.6),
    introduce('earth_spirit', 'es_intro', 'spawn_anim', 0.3),
    introduce('furion', 'np_intro', 'victory', 0.2),
    // "...but my true name of power... is..." then, after a beat, "Carl!"
    introduce('invoker', 'invoker_name', 'cast', carlAt + 0.1, [{ at: carlAt, say: 'invoker_carl', who: 'invoker', gesture: 'victory' }], 1.3),
    introduce('puck', 'puck_intro', 'victory', 2.0),
    // Up and over the ring, looking down at them facing each other; the title.
    {
      label: 'title',
      shot: wide({ bearing: 200, distance: 270, height: 430, spin: 4, aim: 0, fov: 62 }),
      move: { seconds: 3.4, path: 'orbit' },
      hold: Infinity,
      cues: [{ at: -1.2, title: true }],
    },
  ],
  preroll: { move: { seconds: 3.5, path: 'line' }, hold: 5 },
  leave: { seconds: 2.6, path: 'line' },
}
