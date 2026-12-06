// The game starts in the middle of the map like a Dota match: two teams of
// Dota heroes face each other across mid lane in rows of nine, and the player starts
// behind their own team, on the base side of the bridge (2026-12-01, the
// user's request).
//
// Deadlock's map is mirrored across its middle (y = 0): the player's base is
// at y -10000 and mid lane runs north along x -166, where the user stood
// (-166, -1774, 376, facing yaw 90). So their team stands south of the
// middle facing north, the other team the same distance north facing south.
// Spots are dropped onto the real floor when placed (world/npcs.ts), and
// stepped toward mid if one lands inside something.
import type { Vector } from 'modlock'

/** laneX is mid lane's x; the map's middle is y 0. */
const laneX = -166
/** lineY is how far each team's line stands from the middle. */
const lineY = 1100
/** spacing is the distance between heroes in a line (rows of nine: 1120 wide). */
const spacing = 140
/** point is how much further forward the middle of a line stands (a shallow arrowhead). */
const point = 60
/** height is about the street's height there (z 376); the floor is found from it. */
const height = 376

/**
 * ours face north toward the other team; theirs face south. Each side fills
 * rows of `perRow`, front row first; a new hero goes on its Dota side ("Team"
 * in its npc file: Good is ours). Invoker, the hero the player starts as,
 * has a spot too: he stands in it once the player takes over another hero
 * (holding R on one, world/npcs.ts), and whichever hero the player is
 * playing leaves its own.
 */
const ours = [
  'juggernaut', 'legion_commander', 'crystal_maiden', 'earth_spirit', 'brewmaster', 'lion', 'furion', 'marci', 'arc_warden',
  'invoker', 'antimage', 'alchemist', 'beastmaster', 'bounty_hunter', 'centaur', 'chen', 'lina', 'zuus', 'rattletrap', 'dark_willow',
]
const theirs = [
  'pudge', 'bristleback', 'ancient_apparition', 'puck', 'tiny', 'necrolyte', 'sniper', 'axe', 'witchdoctor',
  'abaddon', 'bane', 'batrider', 'blood_seeker', 'broodmother', 'chaos_knight', 'meepo', 'tidehunter', 'dark_seer', 'clinkz',
]
/** perRow is how many heroes stand in one row; rowGap the distance between rows. */
const perRow = 9
const rowGap = 150

export interface Spot {
  at: Vector
  /** yaw is the way it faces, in degrees. */
  yaw: number
}

function line(ids: readonly string[], y: number, yaw: number, forwardY: number, row = 0): [string, Spot][] {
  return ids.map((id, i) => {
    const across = (i - (ids.length - 1) / 2) * spacing
    const ahead = (1 - Math.abs(across) / (spacing * 2)) * point - row * rowGap
    return [id, { at: { x: laneX + across, y: y + forwardY * ahead, z: height }, yaw }]
  })
}

/**
 * lineupSpots gives each hero id its spot. Heroes in neither list (new ones)
 * stand in a second row, alternating sides.
 */
export function lineupSpots(ids: readonly string[]): Map<string, Spot> {
  const extra = ids.filter((id) => !ours.includes(id) && !theirs.includes(id))
  const side = (listed: readonly string[], odd: number) => [...listed.filter((id) => ids.includes(id)), ...extra.filter((_, i) => i % 2 === odd)]
  const rows = (team: string[], y: number, yaw: number, forwardY: number): [string, Spot][] => {
    const out: [string, Spot][] = []
    for (let r = 0; r * perRow < team.length; r++) out.push(...line(team.slice(r * perRow, (r + 1) * perRow), y, yaw, forwardY, r))
    return out
  }
  return new Map([...rows(side(ours, 0), -lineY, 90, 1), ...rows(side(theirs, 1), lineY, -90, -1)])
}

/** behind is how far behind the front line the player starts: behind the second row. */
const behind = 330

/**
 * playerStart is where the player starts and respawns: behind their team
 * (south of it, the base side), facing the other team across the bridge.
 */
export const playerStart: Spot = { at: { x: laneX, y: -lineY - behind, z: height }, yaw: 90 }

/** startsAtMid: the player starts at mid (on), or in the base as Deadlock does (/mid off). */
export const startsAtMid = { on: true }
