// Dota voice lines for the mod: each hero's spawn lines ("What is this, a game
// of some sort?"), which the standing NPCs say, and the lines a played hero
// says: casting an ability ("Sun strike!"), a kill, dying, respawning. They
// are decoded from Dota's pak, compiled for Deadlock and made playable by
// event name. NOTES.md, "Dota voice lines", explains the parts.
//
//   node scripts/voice.mjs            every hero in heroes/
//   node scripts/voice.mjs puck pudge only these (the others keep their lines)
//   node scripts/voice.mjs --force    convert every line again
//
// Steps:
//   1. The lines: resource/subtitles/subtitles_<vo>_english.txt has the
//      caption of each line, keyed <vo>_<file>. The spawn lines are the
//      files named <prefix>_spawn_NN (cosmetic variants such as
//      helmet_snip_spawn are skipped); the others are <prefix>_<group>_NN
//      for the groups in `spoken`, at most `perGroup` of each.
//   2. The audio: `dota-export sound` turns each Dota .vsnd_c into an MP3 at
//      44.1 kHz in content/.../sounds/vo/dota/<hero>/, and Deadlock's
//      resourcecompiler passes it through into a Deadlock .vsnd_c. Deadlock
//      plays only that kind (all its sounds are): Dota's own MP3 (MPEG-2,
//      22.05 kHz) and PCM16 (what the compiler makes from a WAV, lacking
//      lame_enc.dll) both play as clicks.
//   3. The events: soundevents/invoker_dota_vo.vsndevts names each line
//      Dota.VO.<hero>.<file> on Base.Hero.VO (how Deadlock's heroes talk:
//      +2 dB, full volume to ~2250 units), raised to +5 dB. The world voice
//      base (Base.World.VO.Emitter.3d) was quiet: -6 dB world mix, fading
//      from 5 to 1000 units. For /voicetest, Puck's first line also gets
//      .world and .2d (Base.VO.2d) variants.
//   4. The manifests: Deadlock loads event files only through
//      soundevents/soundevents_manifest.vrman. Ours is a copy of Deadlock's
//      (its entries, read from the pak) plus soundevents_manifest_invoker.
//      It shadows Deadlock's on purpose: rerun this after a Deadlock update
//      in case Valve changed the list.
//   5. core/voice.gen.ts: the events and caption text by hero: `greetings`
//      (world/npcs.ts plays them) and `voices` by group (core/voice.ts).
//   6. Cinema lines (cinema/lines.json): the lines the cinema's clips play,
//      whole or cut short (`until`, seconds: `dota-export silences` shows the
//      pauses to cut in), as 2D events Cinema.<id> (narration: heard the same
//      wherever the camera is), with their lengths in cinema/lines.gen.ts.
//
// Never commit or publish the files under modlock-tools (Valve's audio). The
// generated .ts holds only event names and caption text. Mount afterwards
// (scripts/mount.mjs, or .\play.ps1) and restart the game: sound events load
// at start.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

const root = join(import.meta.dirname, '..')
const sdk = join(process.env.MODLOCK_TOOLS_DIR || join(homedir(), 'modlock-tools'))
const content = join(sdk, 'content', 'citadel_addons', 'invoker')
const game = join(sdk, 'game', 'citadel_addons', 'invoker')
const compiler = join(sdk, 'game', 'bin', 'win64', 'resourcecompiler.exe')
const exporter = join(root, 'tools', 'dota-export', 'bin', 'dota-export.exe')
const modlock = join(process.env.LOCALAPPDATA ?? '', 'Programs', 'modlock', 'modlock.exe')
const deadlockPak = process.env.DEADLOCK_VPK ?? 'C:/Program Files (x86)/Steam/steamapps/common/Deadlock/game/citadel/pak01_dir.vpk'
const gen = join(root, 'core', 'voice.gen.ts')
const cinemaSpec = join(root, 'cinema', 'lines.json')
const cinemaGen = join(root, 'cinema', 'lines.gen.ts')
const kv3Header = '<!-- kv3 encoding:text:version{e21c7f3c-8a33-41c5-9977-a76d3a32aa0d} format:generic:version{7412167c-06e9-4698-aff2-e63eb59037e7} -->'
const eventsFile = 'soundevents/invoker_dota_vo.vsndevts'
const ourManifest = 'soundevents/soundevents_manifest_invoker.vrman'
const rootManifest = 'soundevents/soundevents_manifest.vrman'

/** voName maps a hero id to Dota's voice folder and caption file name, where they differ. */
const voName = { crystal_maiden: 'crystalmaiden', blood_seeker: 'bloodseeker' }

function compile(src) {
  execFileSync(compiler, ['-danger_mode_ignore_schema_mismatches', '-game', join(sdk, 'game', 'citadel'), '-i', src, '-nop4', '-f'], { stdio: 'pipe' })
}
function exporterRun(args) {
  try {
    return execFileSync(exporter, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 })
  } catch (e) {
    return String(e.stdout ?? '')
  }
}

/**
 * spoken are the line groups a played hero says, besides the spawn lines:
 * ability_<name> (not the "missed" and "failed" ones), kill, death, respawn.
 * perGroup caps each, since every line is a compiler run.
 */
const spoken = /^(ability_[a-z0-9_]+|cast|kill|death|respawn)$/
const unspoken = /miss|fail|_kill$|laugh|friend|rune/
/** cosmetic voices (arcana, persona, prestige tiers): not the hero's own. */
const cosmetic = /^(arc|pug|pres_t\d|wolf)_/

/**
 * spellNames are a hero's spell ids without underscores: some heroes name
 * their ability lines after the spell, with no ability_ (Earth Spirit's
 * earthspi_bouldersmash_01).
 */
function spellNames(hero) {
  const dir = join(heroDir, hero, 'spells')
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .map((f) => /\bid: '(\w+)'/.exec(readFileSync(join(dir, f), 'utf8'))?.[1]?.replace(/_/g, ''))
    .filter((x) => x)
}
const namesSpell = (group, names) => {
  const g = group.replace(/_/g, '')
  return g.length >= 4 && names.some((n) => n.includes(g) || g.includes(n))
}
const perGroup = 5

const heroDir = join(root, 'heroes')
const force = process.argv.includes('--force')
const wanted = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const allHeroes = readdirSync(heroDir).filter((d) => existsSync(join(heroDir, d, 'index.ts')) || existsSync(join(heroDir, d, 'index.tsx')))
// Always every hero: the event file and the generated list are whole. Naming
// heroes only limits which ones are converted again with --force.
const heroes = allHeroes

// 1-2. Lines and audio.
const lines = {}
for (const hero of heroes) {
  const names = spellNames(hero)
  const vo = voName[hero] ?? hero
  const captions = exporterRun(['cat', `resource/subtitles/subtitles_${vo}_english.txt`])
  let found = []
  for (const m of captions.matchAll(/^\s*"([a-z0-9_]+)"\s+"([^"]*)"/gm)) {
    const [, key, text] = m
    if (!key.startsWith(`${vo}_`)) continue
    const file = key.slice(vo.length + 1)
    // <prefix>_<group>_<NN>: invo_spawn_01, invo_ability_sunstrike_02, invo_kill_05.
    const parts = /^([a-z]+)_([a-z0-9_]+?)_(\d+)$/.exec(file)
    if (!parts) continue
    const group = parts[2]
    if (group !== 'spawn' && (cosmetic.test(group) || unspoken.test(group) || !(spoken.test(group) || namesSpell(group, names)))) continue
    found.push({ file, text, group })
  }
  // Only the hero's own voice: cosmetic voices (kidvoker_spawn for Kid
  // Invoker, who has more lines than Invoker) share the pattern. The real
  // prefix starts the voice name (invo, pud, snip); else the most common.
  const prefixes = {}
  for (const { file, group } of found) if (group === 'spawn') prefixes[file.split('_')[0]] = (prefixes[file.split('_')[0]] ?? 0) + 1
  const ranked = Object.entries(prefixes).sort((a, b) => b[1] - a[1]).map(([p]) => p)
  const main = ranked.find((p) => vo.startsWith(p)) ?? ranked[0]
  found = found.filter(({ file }) => file.split('_')[0] === main)
  // Every spawn line (the NPCs' greetings), and the first few of each other group.
  const taken = {}
  found = found.filter(({ group }) => group === 'spawn' || (taken[group] = (taken[group] ?? 0) + 1) <= perGroup)
  if (found.length === 0) {
    console.log(`${hero}: no spawn lines in subtitles_${vo}_english.txt`)
    continue
  }
  const out = []
  for (const { file, text, group } of found) {
    const dir = join(content, 'sounds', 'vo', 'dota', hero)
    mkdirSync(dir, { recursive: true })
    // Already converted and compiled: keep it (each line is a compiler run).
    const redo = force && (wanted.length === 0 || wanted.includes(hero))
    if (!redo && existsSync(join(dir, `${file}.mp3`)) && existsSync(join(game, 'sounds', 'vo', 'dota', hero, `${file}.vsnd_c`))) {
      out.push({ file, text, group, source: join(dir, `${file}.mp3`), kept: true })
      continue
    }
    const said = exporterRun(['sound', `sounds/vo/${vo}/${file}.vsnd_c`, join(dir, file)])
    rmSync(join(dir, `${file}.wav`), { force: true }) // from the PCM16 attempt
    const wrote = /wrote\s+(\S+\.mp3)/.exec(said)
    if (!wrote) {
      console.log(`${hero}: ${file} has no audio (${said.trim().split('\n').pop()})`)
      continue
    }
    out.push({ file, text, group, source: wrote[1] })
  }
  lines[hero] = out
}

// Compile the audio (one compiler run per line; each takes a moment).
let compiled = 0
for (const [hero, list] of Object.entries(lines)) {
  lines[hero] = list.filter(({ file, source, kept }) => {
    const target = join(game, 'sounds', 'vo', 'dota', hero, `${file}.vsnd_c`)
    if (kept) return true
    try {
      compile(source)
    } catch {
      // the compiler exits non-zero on warnings too; the output decides
    }
    if (!existsSync(target)) {
      console.log(`${hero}: ${file} did not compile`)
      return false
    }
    compiled++
    return true
  })
}

// Lines no longer built (cosmetic voices skipped, a hero's list changed):
// remove their sources and compiled files, so the mount doesn't carry them.
for (const [hero, list] of Object.entries(lines)) {
  const keep = new Set(list.map(({ file }) => file))
  for (const base of [content, game]) {
    const dir = join(base, 'sounds', 'vo', 'dota', hero)
    if (!existsSync(dir)) continue
    for (const name of readdirSync(dir)) {
      if (!keep.has(name.replace(/\.(mp3|wav|vsnd_c)$/, ''))) rmSync(join(dir, name), { force: true })
    }
  }
}

// 6. Cinema lines: converted (and cut) again whenever their entry changes.
const cinema = []
for (const [id, l] of Object.entries(existsSync(cinemaSpec) ? JSON.parse(readFileSync(cinemaSpec, 'utf8')) : {})) {
  const vo = voName[l.hero] ?? l.hero
  const dir = join(content, 'sounds', 'vo', 'dota', 'cinema')
  mkdirSync(dir, { recursive: true })
  const mp3 = join(dir, `${id}.mp3`)
  const target = join(game, 'sounds', 'vo', 'dota', 'cinema', `${id}.vsnd_c`)
  const stamp = join(dir, `${id}.spec.json`)
  const spec = JSON.stringify({ hero: l.hero, file: l.file, until: l.until ?? null })
  const same = existsSync(stamp) && readFileSync(stamp, 'utf8') === spec
  if (force || !same || !existsSync(mp3) || !existsSync(target)) {
    const said = exporterRun(['sound', `sounds/vo/${vo}/${l.file}.vsnd_c`, join(dir, id), ...(l.until ? ['--until', String(l.until)] : [])])
    if (!/wrote\s+\S+\.mp3/.test(said)) {
      console.log(`cinema: ${id} (${l.hero} ${l.file}) has no audio`)
      continue
    }
    try {
      compile(mp3)
    } catch {
      // the output decides
    }
    if (!existsSync(target)) {
      console.log(`cinema: ${id} did not compile`)
      continue
    }
    writeFileSync(stamp, spec)
    compiled++
  }
  // 128 kbps MP3: its length from its size.
  const seconds = Math.round(((readFileSync(mp3).length * 8) / 128000) * 100) / 100
  cinema.push({ id, event: `Cinema.${id}`, text: l.text ?? '', seconds, vsnd: `sounds/vo/dota/cinema/${id}.vsnd` })
}

// 3. Events.
const volume = 5
const event = (name, base, vsnd) => `\t"${name}" = \n\t{\n\t\tbase = "${base}"\n\t\tvolume = ${volume}\n\t\tvsnd_files = "${vsnd}"\n\t}`
const events = Object.entries(lines).flatMap(([hero, list]) =>
  list.map(({ file }) => event(eventName(hero, file), 'Base.Hero.VO', `sounds/vo/dota/${hero}/${file}.vsnd`)),
)
if (lines.puck?.some((l) => l.file === 'puck_spawn_05')) {
  const vsnd = 'sounds/vo/dota/puck/puck_spawn_05.vsnd'
  events.push(event('Dota.VO.puck.puck_spawn_05.world', 'Base.World.VO.Emitter.3d', vsnd), event('Dota.VO.puck.puck_spawn_05.2d', 'Base.VO.2d', vsnd))
}
for (const c of cinema) events.push(event(c.event, 'Base.VO.2d', c.vsnd))
writeText(eventsFile, `${kv3Header}\n{\n${events.join('\n')}\n}\n`)

// 4. Manifests: ours, and Deadlock's root list plus ours.
// Every event file of ours: the voice lines and scripts/dotasounds.mjs's spell sounds.
const ourEvents = readdirSync(join(content, 'soundevents'))
  .filter((f) => /^invoker_dota_.*\.vsndevts$/.test(f))
  .sort()
  .map((f) => `soundevents/${f}`)
writeText(ourManifest, manifest(ourEvents))
const unpacked = join(root, '.cache', 'voice')
execFileSync(modlock, ['vpk', 'unpack', deadlockPak, unpacked, `${rootManifest}_c`], { stdio: 'pipe' })
const theirs = [...new Set(readFileSync(join(unpacked, `${rootManifest}_c`), 'latin1').match(/soundevents\/[a-z0-9_/]+\.vrman/g) ?? [])].filter(
  (p) => p !== rootManifest && p !== ourManifest,
)
if (theirs.length === 0) throw new Error(`no entries found in Deadlock's ${rootManifest}_c`)
writeText(rootManifest, manifest([...theirs, ourManifest]))
for (const f of [eventsFile, ourManifest, rootManifest]) {
  try {
    compile(join(content, f))
  } catch {
    // checked below
  }
  if (!existsSync(join(game, `${f}_c`))) throw new Error(`${f} did not compile`)
}

// 5. The code's list.
// 128 kbps MP3s: a line's length from its size (the cinema's showcase times its beats by it).
const secondsOf = (mp3) => Math.round(((readFileSync(mp3).length * 8) / 128000) * 100) / 100
const lineOf = (hero, { file, text, source }) =>
  `{ event: ${JSON.stringify(eventName(hero, file))}, text: ${JSON.stringify(text)}, seconds: ${secondsOf(source)} },`
const body = Object.entries(lines)
  .map(([hero, list]) => `  ${JSON.stringify(hero)}: [\n${list.filter((l) => l.group === 'spawn').map((l) => `    ${lineOf(hero, l)}`).join('\n')}\n  ],`)
  .join('\n')
const voiceBody = Object.entries(lines)
  .map(([hero, list]) => {
    const groups = {}
    for (const l of list) if (l.group !== 'spawn') (groups[l.group] ??= []).push(l)
    const inner = Object.entries(groups)
      .map(([group, ls]) => `    ${JSON.stringify(group)}: [\n${ls.map((l) => `      ${lineOf(hero, l)}`).join('\n')}\n    ],`)
      .join('\n')
    return `  ${JSON.stringify(hero)}: {\n${inner}\n  },`
  })
  .join('\n')
writeFileSync(
  gen,
  `// Generated by scripts/voice.mjs: Dota voice lines compiled into the mount,
// by hero id (event names, caption text and length). Don't edit by hand.

export interface VoiceLine {
  readonly event: string
  readonly text: string
  /** seconds is the line's length. */
  readonly seconds: number
}

/** greetings are each hero's spawn lines. */
export const greetings: Readonly<Record<string, readonly VoiceLine[]>> = {
${body}
}

/** voices are the lines a played hero says, by hero and group: ability_<name>, kill, death, respawn. */
export const voices: Readonly<Record<string, Readonly<Record<string, readonly VoiceLine[]>>>> = {
${voiceBody}
}
`,
)
writeFileSync(
  cinemaGen,
  `// Generated by scripts/voice.mjs from cinema/lines.json: the voice lines the
// cinema's clips play (2D event names, caption text, length in seconds).
// Don't edit by hand.

export interface CinemaLine {
  readonly event: string
  readonly text: string
  readonly seconds: number
}

export const cinemaLines = {
${cinema.map((c) => `  ${c.id}: { event: ${JSON.stringify(c.event)}, text: ${JSON.stringify(c.text)}, seconds: ${c.seconds} },`).join('\n')}
} as const satisfies Record<string, CinemaLine>

export type CinemaLineId = keyof typeof cinemaLines
`,
)
console.log(`voice: ${cinema.length} cinema lines`)
console.log(`voice: ${compiled} lines for ${Object.keys(lines).length} heroes; Deadlock's manifest entries: ${theirs.join(', ')}`)

function eventName(hero, file) {
  return `Dota.VO.${hero}.${file}`
}
function manifest(entries) {
  return `${kv3Header}\n{\n\tresourceManifest = \n\t[\n${entries.map((e) => `\t\t"${e}",`).join('\n')}\n\t]\n}\n`
}
function writeText(rel, text) {
  const p = join(content, rel)
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, text)
}
