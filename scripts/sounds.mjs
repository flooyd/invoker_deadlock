// Deadlock's sound event names: list them, search them, and check that every
// name the mod plays exists (a wrong name plays nothing, silently).
//
//   node scripts/sounds.mjs                 check every sound('...') name in the code
//   node scripts/sounds.mjs hook teleport   search the names (regexes, case-insensitive)
//   node scripts/sounds.mjs --refresh       rebuild the cached list after a game update
//
// The list is read from the soundevents/*.vsndevts_c files in Deadlock's pak
// with `modlock kv3` and cached in .cache/sound_events.txt (not committed).
// It takes a minute or two the first time.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const cache = join(root, '.cache', 'sound_events.txt')
const modlock = join(process.env.LOCALAPPDATA ?? '', 'Programs', 'modlock', 'modlock.exe')
const pak = process.env.DEADLOCK_VPK ?? 'C:/Program Files (x86)/Steam/steamapps/common/Deadlock/game/citadel/pak01_dir.vpk'

function build() {
  const listing = execFileSync(modlock, ['vpk', 'list', pak], { encoding: 'utf8', maxBuffer: 1 << 28 })
  const files = listing
    .split(/\r?\n/)
    .map((l) => l.trim().split(/\s+/).pop() ?? '')
    .filter((f) => f.startsWith('soundevents/') && f.endsWith('.vsndevts_c'))
  const names = new Set()
  for (const f of files) {
    let out = ''
    try {
      out = execFileSync(modlock, ['kv3', '--archive', pak, f], { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] })
    } catch {
      continue
    }
    // Top-level keys of the JSON are the event names ("Bebop.Hook.Cast": {...}).
    for (const m of out.matchAll(/^ {2}"([A-Za-z0-9_]+\.[A-Za-z0-9_.]+)"\s*:/gm)) names.add(m[1])
  }
  mkdirSync(join(root, '.cache'), { recursive: true })
  writeFileSync(cache, [...names].sort().join('\n') + '\n')
  console.log(`sounds: ${names.size} events from ${files.length} files -> .cache/sound_events.txt`)
}

function load() {
  if (!existsSync(cache)) build()
  const names = new Set(readFileSync(cache, 'utf8').split(/\r?\n/).filter(Boolean))
  // The mod's own events: Dota voice lines (scripts/voice.mjs) and Dota spell
  // sounds (scripts/dotasounds.mjs).
  const ours = join(process.env.MODLOCK_TOOLS_DIR || join(homedir(), 'modlock-tools'), 'content', 'citadel_addons', 'invoker', 'soundevents')
  for (const f of existsSync(ours) ? readdirSync(ours) : []) {
    if (!/^invoker_dota_.*\.vsndevts$/.test(f)) continue
    for (const m of readFileSync(join(ours, f), 'utf8').matchAll(/^\t"([^"]+)" =/gm)) names.add(m[1])
  }
  return names
}

function* sources(dir) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.') || name === 'build') continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* sources(p)
    else if (/\.(ts|tsx)$/.test(name)) yield p
  }
}

const args = process.argv.slice(2)
if (args.includes('--refresh')) {
  build()
} else if (args.length > 0) {
  const all = [...load()]
  for (const q of args) {
    const re = new RegExp(q, 'i')
    const hits = all.filter((n) => re.test(n))
    console.log(`${q}: ${hits.length}`)
    for (const n of hits.slice(0, 80)) console.log(`  ${n}`)
  }
} else {
  const known = load()
  let bad = 0
  let seen = 0
  for (const file of sources(root)) {
    const text = readFileSync(file, 'utf8')
    // Any quoted Capitalized.Dotted.Name: sound(e, 'Bebop.Hook.Cast'), swingSound
    // fields, and name maps such as Invoker's SOUND.
    const re = /'([A-Z][A-Za-z0-9_]*\.[A-Z][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)*)'/g
    for (const m of text.matchAll(re)) {
      seen++
      if (!known.has(m[1])) {
        bad++
        console.log(`MISSING ${m[1]}  (${file.slice(root.length + 1)})`)
      }
    }
  }
  console.log(`sounds: ${seen} uses checked, ${bad} missing`)
  process.exit(bad > 0 ? 1 : 0)
}
