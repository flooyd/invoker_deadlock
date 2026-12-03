// Dota's own spell and attack sounds for the mod: every dotaSound('Hero_X.Y',
// 'Deadlock.Fallback') named in the code is looked up in Dota's sound event
// files, its audio converted for Deadlock, and the event made playable under
// its Dota name. NOTES.md, "Dota sounds", explains the parts.
//
//   node scripts/dotasounds.mjs                 every dotaSound('...') in the code
//   node scripts/dotasounds.mjs --force         convert the audio again
//   node scripts/dotasounds.mjs --find invoker  list a Dota hero's events and their files
//   node scripts/dotasounds.mjs --find meteor   (any regex; searches every event file)
//
// Steps:
//   1. The event: Dota's soundevents/game_sounds_heroes/game_sounds_<hero>.vsndevts_c
//      (read with `modlock kv3`) names the event's audio files and volume.
//   2. The audio: `dota-export sound` turns each .vsnd_c into a 44.1 kHz MP3
//      under sounds/dota/..., the only kind Deadlock plays (NOTES.md, "Dota
//      voice lines"), and Deadlock's resourcecompiler passes it through.
//   3. The events: soundevents/invoker_dota_sfx.vsndevts gives each event its
//      Dota name on a Deadlock ability base, so it falls off with distance
//      like Deadlock's own spells. Several files in one event play at random.
//   4. The manifest: soundevents_manifest_invoker.vrman lists every
//      invoker_dota_*.vsndevts (this file and voice.mjs's). The root manifest
//      that includes it is voice.mjs's work: run that first on a fresh build.
//   5. core/sounds.gen.ts: the names that compiled. dotaSound() picks the
//      Deadlock fallback for any other.
//
// Never commit or publish the files under modlock-tools (Valve's audio). The
// generated .ts holds only event names. Mount afterwards (.\play.ps1) and
// restart the game: sound events load at start.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

const root = join(import.meta.dirname, '..')
const sdk = join(process.env.MODLOCK_TOOLS_DIR || join(homedir(), 'modlock-tools'))
const content = join(sdk, 'content', 'citadel_addons', 'invoker')
const game = join(sdk, 'game', 'citadel_addons', 'invoker')
const compiler = join(sdk, 'game', 'bin', 'win64', 'resourcecompiler.exe')
const exporter = join(root, 'tools', 'dota-export', 'bin', 'dota-export.exe')
const modlock = join(process.env.LOCALAPPDATA ?? '', 'Programs', 'modlock', 'modlock.exe')
const dotaPak = process.env.DOTA_VPK ?? 'C:/Program Files (x86)/Steam/steamapps/common/dota 2 beta/game/dota/pak01_dir.vpk'
const gen = join(root, 'core', 'sounds.gen.ts')
const cacheDir = join(root, '.cache', 'dota_soundevents')
const kv3Header = '<!-- kv3 encoding:text:version{e21c7f3c-8a33-41c5-9977-a76d3a32aa0d} format:generic:version{7412167c-06e9-4698-aff2-e63eb59037e7} -->'
const eventsFile = 'soundevents/invoker_dota_sfx.vsndevts'
const ourManifest = 'soundevents/soundevents_manifest_invoker.vrman'
const rootManifest = 'soundevents/soundevents_manifest.vrman'

/**
 * bases are the Deadlock events ours build on, by the kind the code names
 * (dotaSound's third argument). Detached: heard from where it plays, also by
 * the caster (Base.Ability plays the caster's own sounds in their head).
 * 'ult' carries further (Sun Strike, Chaos Meteor).
 */
const bases = { default: 'Base.Ability.Detached', ult: 'Base.Ability.Ult.Detached' }
/**
 * gain is added to every event, in dB. The audio is normalized to -15 dBFS
 * RMS by dota-export; Deadlock's ability events sit between 0 and +3.
 */
const gain = 3

function compile(src) {
  execFileSync(compiler, ['-danger_mode_ignore_schema_mismatches', '-game', join(sdk, 'game', 'citadel'), '-i', src, '-nop4', '-f'], { stdio: 'pipe' })
}
function run(file, args) {
  try {
    return execFileSync(file, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 27 })
  } catch (e) {
    return String(e.stdout ?? '')
  }
}

// ---- Dota's event files ----------------------------------------------------

/** eventFile reads one of Dota's sound event files as { event: definition }, cached. */
function eventFile(path) {
  const cached = join(cacheDir, path.replace(/[\\/]/g, '__') + '.json')
  if (!existsSync(cached) || statSync(cached).mtimeMs < statSync(dotaPak).mtimeMs) {
    const out = run(modlock, ['kv3', '--archive', dotaPak, path])
    mkdirSync(cacheDir, { recursive: true })
    writeFileSync(cached, out.trim().startsWith('{') ? out : '{}')
  }
  try {
    return JSON.parse(readFileSync(cached, 'utf8'))
  } catch {
    return {}
  }
}

let allFiles
/** eventFiles lists Dota's game sound event files (not voices or music). */
function eventFiles() {
  allFiles ??= run(exporter, ['list', 'soundevents/'])
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((f) => f.endsWith('.vsndevts_c') && !/voscripts|music|soundevents\/vo\//.test(f))
  return allFiles
}

/** findEvent returns Dota's definition of an event: the hero's own file first, then every file. */
function findEvent(name) {
  const hero = /^Hero_([A-Za-z0-9]+)\./.exec(name)?.[1].toLowerCase()
  const guess = hero ? `soundevents/game_sounds_heroes/game_sounds_${hero}.vsndevts_c` : undefined
  if (guess && eventFiles().includes(guess)) {
    const def = eventFile(guess)[name]
    if (def) return def
  }
  for (const f of eventFiles()) {
    const def = eventFile(f)[name]
    if (def) return def
  }
  return undefined
}

function filesOf(def) {
  const v = def.vsnd_files ?? def.vsnd_files_track_01
  return (Array.isArray(v) ? v : v ? [v] : []).filter((f) => typeof f === 'string')
}

// ---- --find ----------------------------------------------------------------

const args = process.argv.slice(2)
if (args[0] === '--find') {
  const q = args[1] ?? ''
  const heroFile = `soundevents/game_sounds_heroes/game_sounds_${q.toLowerCase()}.vsndevts_c`
  const where = eventFiles().includes(heroFile) ? [heroFile] : eventFiles()
  const re = where.length === 1 ? /./ : new RegExp(q, 'i')
  for (const f of where) {
    for (const [name, def] of Object.entries(eventFile(f))) {
      if (!re.test(name)) continue
      console.log(`${name}  vol ${def.volume ?? 1}  ${filesOf(def).map((x) => x.replace(/^sounds\//, '')).join(', ')}`)
    }
  }
  process.exit(0)
}

// ---- The code's names ------------------------------------------------------

function* sources(dir) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.') || name === 'build' || name === 'dist') continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* sources(p)
    else if (/\.(ts|tsx)$/.test(name)) yield p
  }
}
/** wanted: event name -> kind ('default' or 'ult'). */
const wanted = new Map()
for (const file of sources(root)) {
  for (const m of readFileSync(file, 'utf8').matchAll(/dotaSound\(\s*'([^']+)'\s*,\s*'[^']*'(?:\s*,\s*'(\w+)')?/g)) {
    if (!wanted.has(m[1]) || m[2]) wanted.set(m[1], m[2] ?? wanted.get(m[1]) ?? 'default')
  }
}

// ---- Audio and events ------------------------------------------------------

const force = args.includes('--force')
const events = []
const done = []
let converted = 0
for (const [name, kind] of [...wanted].sort()) {
  const def = findEvent(name)
  if (!def) {
    console.log(`MISSING ${name}: not in Dota's sound events (try --find)`)
    continue
  }
  const vsnds = []
  for (const f of filesOf(def)) {
    // sounds/weapons/hero/invoker/invoke.vsnd -> sounds/dota/weapons/hero/invoker/invoke
    const rel = f.replace(/^sounds\//, '').replace(/\.vsnd$/, '')
    const source = join(content, 'sounds', 'dota', rel)
    const target = join(game, 'sounds', 'dota', `${rel}.vsnd_c`)
    if (force || !existsSync(target)) {
      const said = run(exporter, ['sound', `${f}_c`, source])
      if (!/wrote\s+\S+\.mp3/.test(said)) {
        console.log(`${name}: ${f} has no audio (${said.trim().split('\n').pop()})`)
        continue
      }
      try {
        compile(`${source}.mp3`)
      } catch {
        // the compiler exits non-zero on warnings too; the output decides
      }
      if (!existsSync(target)) {
        console.log(`${name}: ${f} did not compile`)
        continue
      }
      converted++
    }
    vsnds.push(`sounds/dota/${rel}.vsnd`)
  }
  if (vsnds.length === 0) {
    console.log(`MISSING ${name}: none of its audio converted`)
    continue
  }
  // Dota's volume is linear (1 = full); Deadlock's is dB.
  const linear = typeof def.volume === 'number' && def.volume > 0 ? def.volume : 1
  const volume = Math.max(-12, Math.min(8, Math.round((gain + 20 * Math.log10(linear)) * 10) / 10))
  const list = vsnds.length === 1 ? `"${vsnds[0]}"` : `\n\t\t[\n${vsnds.map((v) => `\t\t\t"${v}",`).join('\n')}\n\t\t]`
  events.push(`\t"${name}" = \n\t{\n\t\tbase = "${bases[kind] ?? bases.default}"\n\t\tvolume = ${volume}\n\t\tvsnd_files = ${list}\n\t}`)
  done.push(name)
}

writeText(eventsFile, `${kv3Header}\n{\n${events.join('\n')}\n}\n`)
// Every event file of ours: this one and the voice lines'.
const ours = readdirSync(join(content, 'soundevents'))
  .filter((f) => /^invoker_dota_.*\.vsndevts$/.test(f))
  .sort()
  .map((f) => `soundevents/${f}`)
writeText(ourManifest, `${kv3Header}\n{\n\tresourceManifest = \n\t[\n${ours.map((e) => `\t\t"${e}",`).join('\n')}\n\t]\n}\n`)
for (const f of [eventsFile, ourManifest]) {
  try {
    compile(join(content, f))
  } catch {
    // checked below
  }
  if (!existsSync(join(game, `${f}_c`))) throw new Error(`${f} did not compile`)
}
if (!existsSync(join(game, `${rootManifest}_c`))) {
  console.log(`NOTE: ${rootManifest} isn't built yet, so the game won't load these. Run node scripts/voice.mjs once.`)
}

writeFileSync(
  gen,
  `// Generated by scripts/dotasounds.mjs: Dota sound events compiled into the
// mount (names only). Don't edit by hand.

export const compiledSounds: ReadonlySet<string> = new Set([
${done.map((n) => `  ${JSON.stringify(n)},`).join('\n')}
])
`,
)
console.log(`dotasounds: ${done.length} of ${wanted.size} events (${converted} files converted)`)
// A missing sound isn't a failure: the spell plays its Deadlock fallback, and
// `node scripts/sounds.mjs` reports the name.
process.exit(0)

function writeText(rel, text) {
  const p = join(content, rel)
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, text)
}
