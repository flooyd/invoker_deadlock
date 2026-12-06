// What a played hero says: Dota's own voice lines (scripts/voice.mjs), by
// group. A hero calls out its ability as it casts ("Sun strike!"), and speaks
// when it spawns, kills, dies and returns.
//
//   speak(pawn.entity, 'invoker', 'ability_sunstrike', 0.6)
//   speak(pawn.entity, hero.id, abilityGroup(hero.id, spell.id), 0.5)
//
// A hero says one thing at a time: a line is skipped while the last one is
// still playing. Lines are sounds only (no caption). They are heard in game
// after a mount and restart; a hero or group without lines says nothing.
import { emitSound } from 'modlock'

import { now } from './clock'
import { greetings, type VoiceLine, voices } from './voice.gen'

/** quietUntil is when each speaker (by entity) may talk again. */
const quietUntil = new Map<number, number>()
/** last is the line last said of each hero/group, so it isn't said twice running. */
const last = new Map<string, VoiceLine>()

function linesOf(hero: string, group: string): readonly VoiceLine[] {
  return (group === 'spawn' ? greetings[hero] : voices[hero]?.[group]) ?? []
}

/**
 * speak has the hero say one of its lines of group (ability_<name>, kill,
 * death, respawn, spawn) on entity, with the given chance, unless it spoke
 * within the last `gap` seconds. It returns the line said, if any.
 */
export function speak(entity: number | undefined, hero: string, group: string | undefined, chance = 1, gap = 3): VoiceLine | undefined {
  if (entity === undefined || entity === 0 || group === undefined) return undefined
  const lines = linesOf(hero, group)
  if (lines.length === 0) return undefined
  const t = now()
  if (t < (quietUntil.get(entity) ?? 0) || Math.random() >= chance) return undefined
  const key = `${hero}/${group}`
  const pool = lines.length > 1 ? lines.filter((l) => l !== last.get(key)) : lines
  const line = pool[Math.floor(Math.random() * pool.length)]
  last.set(key, line)
  quietUntil.set(entity, t + gap)
  emitSound(entity, line.event)
  return line
}

/**
 * renamed are spells whose lines Dota recorded under an older name: Nature's
 * Call was Force of Nature, Cinder Brew was Drunken Haze, and Pudge's
 * Dismember lines are filed as Devour; Necrophos' Death Pulse
 * and Ghost Shroud are Toxic and Sadist, Lion's Hex is Voodoo, Beastmaster's
 * summons are summonsboar and summonsbird, Blood Rite is Blood Bath (and
 * Bloodseeker is "blod"), Shadow Walk is Wind Walk, Divine Favor is Test of
 * Faith.
 */
const renamed: Readonly<Record<string, string>> = {
  'furion/nature_s_call': 'ability_force',
  'brewmaster/cinder_brew': 'ability_drunkenhaze',
  'pudge/dismember': 'ability_devour',
  'earth_spirit/stone_remnant': 'stonecaller',
  'necrolyte/death_pulse': 'ability_tox',
  'necrolyte/ghost_shroud': 'ability_sadist',
  'lion/hex': 'ability_voodoo',
  'beastmaster/summon_razorback': 'ability_summonsboar',
  'beastmaster/summon_raptors': 'ability_summonsbird',
  'blood_seeker/bloodrage': 'ability_blodrage',
  'blood_seeker/blood_rite': 'ability_blodbath',
  'bounty_hunter/shadow_walk': 'ability_windwalk',
  'chaos_knight/reality_rift': 'ability_realrift',
  'chen/divine_favor': 'ability_test',
  'chen/hand_of_god': 'ability_handgod',
  'dark_seer/wall_of_replica': 'ability_wallr',
  'clinkz/skeleton_walk': 'ability_wind',
}

/** others are the groups that are not about an ability. */
const others = new Set(['spawn', 'cast', 'kill', 'death', 'respawn'])

/**
 * abilityGroup finds the hero's line group for a spell id. Dota names them
 * after the ability, loosely: ability_coldsnap for cold_snap, ability_hook
 * for meat_hook, ability_orb for illusory_orb, Earth Spirit's bouldersmash
 * for boulder_smash. An exact match first, then the longest name that the id
 * holds or that holds the id, then the hero's generic cast lines (Crystal
 * Maiden has only those).
 */
export function abilityGroup(hero: string, spellId: string): string | undefined {
  const mine = voices[hero]
  if (!mine) return undefined
  const alias = renamed[`${hero}/${spellId}`]
  if (alias && mine[alias]) return alias
  const id = spellId.replace(/_/g, '')
  let best: string | undefined
  let bestLength = 0
  for (const group of Object.keys(mine)) {
    if (others.has(group)) continue
    const name = group.replace(/^ability_/, '').replace(/_/g, '')
    if (name === id) return group
    if (name.length >= 3 && (id.includes(name) || name.includes(id)) && name.length > bestLength) {
      best = group
      bestLength = name.length
    }
  }
  return best ?? (mine.cast ? 'cast' : undefined)
}

/** forgetSpeakers clears who spoke when, as when the world reloads. */
export function forgetSpeakers(): void {
  quietUntil.clear()
}
