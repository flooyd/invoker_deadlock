// Imports Dota heroes' models into Deadlock: export, prepare, compile, mount.
// Runs on Windows and Linux (assets/build.ps1 calls this).
//
//   node assets/build.mjs natures_prophet     export from Dota (first time), then build
//   node assets/build.mjs puck brewmaster     just these heroes
//   node assets/build.mjs                     every hero already imported
//   node assets/build.mjs puck --export       export again, replacing the exported files
//   node assets/build.mjs --no-mount          compile only (do this while Deadlock is open;
//                                             play copies the models in at the next start)
//   node assets/build.mjs --force-materials   redo materials that already exist
//   node assets/build.mjs tiny_01 --no-scaffold   models only: no heroes/<hero> (a variant)
//   node assets/build.mjs --all               everything the mod needs: every model it uses,
//                                             voice lines, sounds, modlock build, mount
//                                             (./play.sh runs this itself the first time)
// (The PowerShell spellings -NoMount, -Export, -ForceMaterials, -NoScaffold work too.)
//
// Heroes go by Dota's model folder (furion, nevermore, zuus, ...); common names
// work too (natures_prophet, shadow_fiend, zeus), see aliases. The export is
// tools/dota-export export-model, the same decompile as Source 2 Viewer's
// "Decompile & export" on models/heroes/<hero>/, read straight from Dota's pak.
// A hand export from Source 2 Viewer into the folder below works as well.
//   ~/modlock-tools/content/citadel_addons/invoker/models/heroes/<hero>/
//
// Steps per hero (assets/prepare_hero.py): classify the exported models, merge
// the body parts into <hero>_full.vmdl, strip the lean layers, convert the
// materials, write .prepared.json. Then compile what it lists with the Modlock
// Tools resourcecompiler (through Proton on Linux), write core/models.gen.ts
// (scripts/catalog.mjs), and copy the addon into
// Deadlock/game/citadel/invoker_local (scripts/mount.mjs).
// Nothing here goes into git: Valve owns these assets.
//
// MODLOCK_TOOLS_DIR, PYTHON: where Modlock Tools and Python are, when not
// ~/modlock-tools and `python` (Windows) or `python3` (release/setup.ps1 sets them).
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { compile, compileMany, compilerExe, contentAddon as addon, exporter, gameAddon, isWindows, locateProton, modlock, root, toolsDir } from '../scripts/platform.mjs'

const python = process.env.PYTHON || (isWindows ? 'python' : 'python3')
const modelsDir = join(addon, 'models', 'heroes')
const toolDir = join(root, 'tools', 'dota-export')
const here = import.meta.dirname
const node = process.execPath
const cyan = (t) => (process.stdout.isTTY ? `\x1b[36m${t}\x1b[0m` : t)
const yellow = (t) => (process.stdout.isTTY ? `\x1b[33m${t}\x1b[0m` : t)
const red = (t) => (process.stdout.isTTY ? `\x1b[31m${t}\x1b[0m` : t)

// Names players use -> Dota's model folder. Folders not listed here are used as given;
// `tools/dota-export/bin/dota-export list models/heroes/` shows them all.
const aliases = {
  natures_prophet: 'furion', prophet: 'furion', np: 'furion',
  shadow_fiend: 'nevermore', sf: 'nevermore',
  zeus: 'zuus',
  clockwerk: 'rattletrap',
  timbersaw: 'shredder',
  windranger: 'windrunner',
  outworld_destroyer: 'obsidian_destroyer', outworld_devourer: 'obsidian_destroyer',
  lifestealer: 'life_stealer',
  magnus: 'magnataur',
  necrophos: 'necrolyte',
  io: 'wisp',
  underlord: 'abyssal_underlord',
  queen_of_pain: 'queenofpain', qop: 'queenofpain',
  anti_mage: 'antimage', am: 'antimage',
  vengeful_spirit: 'vengeful',
  treant: 'treant_protector',
  templar_assassin: 'lanaya',
  naga_siren: 'siren',
  bloodseeker: 'blood_seeker',
  witch_doctor: 'witchdoctor',
  shadow_shaman: 'shadowshaman',
  winter_wyvern: 'winterwyvern',
  nyx_assassin: 'nerubian_assassin',
  riki: 'rikimaru',
  drow_ranger: 'drow',
  gyrocopter: 'gyro',
  tiny: 'tiny_04', // fully grown; its tree variant borrows tiny_01's tree (build tiny_01 --no-scaffold first)
}

// Dota model folders outside models/heroes/: units the mod puts in the world
// (the lane creeps), not heroes. Each exports to the same path in the addon,
// builds like a hero's folder, and is never scaffolded as a playable hero.
const otherFolders = {
  creep_2021_radiant: 'models/creeps/lane_creeps/creep_2021_radiant',
  creep_2021_dire: 'models/creeps/lane_creeps/creep_2021_dire',
  roshan: 'models/creeps/roshan',
}
const dotaFolder = (name) => otherFolders[name] ?? `models/heroes/${name}`
const localFolder = (name) => join(addon, ...dotaFolder(name).split('/'))

// Arguments: bare words are heroes; flags in either spelling.
const flags = new Set()
let heroes = []
for (const a of process.argv.slice(2)) {
  if (a.startsWith('-')) flags.add(a.replace(/^-+/, '').replace(/-/g, '').toLowerCase())
  else heroes.push(a)
}
const unknown = [...flags].filter((f) => !['nomount', 'forcematerials', 'export', 'noscaffold', 'all'].includes(f))
if (unknown.length) {
  console.error(`unknown option ${unknown.join(', ')}; see the top of assets/build.mjs`)
  process.exit(2)
}
const noMount = flags.has('nomount')
const forceMaterials = flags.has('forcematerials')
const reExport = flags.has('export')
const all = flags.has('all')
// --all builds models for heroes that already have code: never scaffold.
const noScaffold = flags.has('noscaffold') || all

/** run runs a program with its output shown, and returns its exit code. */
function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: 'inherit' })
  if (r.error) throw r.error
  return r.status ?? 1
}

// Before anything: the tools every later step needs. Without them each step
// fails on its own, in a wall of "missing" lines.
{
  const problems = []
  if (!existsSync(compilerExe))
    problems.push(`Modlock Tools (Deadlock's compiler) isn't installed in ${toolsDir}. Install it:
    ${isWindows ? 'irm https://raw.githubusercontent.com/paralin/modlock-sdk/master/install.ps1 | iex' : 'curl -fsSL https://raw.githubusercontent.com/paralin/modlock-sdk/master/install.sh | bash'}`)
  if (spawnSync(modlock, ['--version'], { stdio: 'ignore' }).status !== 0)
    problems.push(`modlock isn't installed (looked for ${modlock}). Install it:
    ${isWindows ? 'irm https://raw.githubusercontent.com/paralin/modlock/master/install.ps1 | iex' : 'curl -fsSL https://raw.githubusercontent.com/paralin/modlock/master/install.sh | sh'}`)
  if (!isWindows) {
    try {
      locateProton()
    } catch (e) {
      problems.push(e.message)
    }
    if (spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status !== 0) problems.push('ffmpeg is missing (it converts the Dota sounds): sudo pacman -S ffmpeg')
  }
  if (problems.length) {
    console.error(red('Not ready to build:'))
    for (const p of problems) console.error(`- ${p}`)
    process.exit(1)
  }
}

// 0. The exporter: built the first time, and again whenever its source changed.
//    A release ships it built, without its source.
const mtime = (f) => (existsSync(f) ? statSync(f).mtimeMs : 0)
const sources = ['Program.cs', 'dota-export.csproj'].map((f) => join(toolDir, f)).filter(existsSync)
if (!existsSync(exporter) || (sources.length && mtime(exporter) < Math.max(...sources.map(mtime)))) {
  let code
  try {
    code = run('dotnet', ['build', '-c', 'Release', '-o', join(toolDir, 'bin'), join(toolDir, 'dota-export.csproj')])
  } catch (e) {
    throw new Error(`building tools/dota-export needs the .NET 10 SDK (dotnet): ${e.message}`)
  }
  if (code !== 0) throw new Error('building tools/dota-export failed')
}

/**
 * allModels is every model folder the mod uses: each hero under heroes/ (its
 * folder is Dota's model folder, through aliases), the models other code
 * borrows (Gyrocopter and Vengeful Spirit stand at mid; Tiny's tree comes
 * from tiny_01, so it goes first), the lane creeps and Roshan.
 */
function allModels() {
  const coded = readdirSync(join(root, 'heroes')).filter((n) => statSync(join(root, 'heroes', n)).isDirectory())
  return [...new Set(['tiny_01', ...coded, 'gyro', 'vengeful', ...Object.keys(otherFolders)])]
}
if (all) heroes = allModels()
if (heroes.length === 0) {
  heroes = existsSync(modelsDir) ? readdirSync(modelsDir).filter((n) => statSync(join(modelsDir, n)).isDirectory()) : []
  heroes.push(...Object.keys(otherFolders).filter((n) => existsSync(join(localFolder(n), '.prepared.json'))))
}
if (heroes.length === 0) {
  console.error('No heroes are built here yet, so there is nothing to rebuild. Name the ones to build,')
  console.error('such as: node assets/build.mjs invoker puck, or build everything: node assets/build.mjs --all')
  process.exit(1)
}
heroes = heroes.map((h) => {
  const key = h.toLowerCase().replace(/[ '-]+/g, '_')
  return aliases[key] ?? key
})

const manifestOf = (hero) => JSON.parse(readFileSync(join(localFolder(hero), '.prepared.json'), 'utf8'))
const failed = []
for (const hero of heroes) {
  console.log(cyan(`=== ${hero}`))
  // 0b. Export from Dota's pak when the hero isn't here yet (or --export asks again).
  const folder = localFolder(hero)
  const hasModel = existsSync(folder) && readdirSync(folder).some((n) => n.endsWith('.vmdl'))
  if (reExport || !hasModel) {
    const r = spawnSync(exporter, ['export-model', addon, ...(reExport ? ['--force'] : []), `${dotaFolder(hero)}/`], {
      encoding: 'utf8',
      maxBuffer: 1 << 28,
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    if (r.error) throw r.error
    for (const line of (r.stdout ?? '').split(/\r?\n/)) if (/^(wrote|kept|MISSING)/.test(line)) console.log(line)
    if (r.status !== 0) throw new Error(`no Dota models under ${dotaFolder(hero)}/ (see: ${exporter} list models/heroes/)`)
  }
  // 1. Prepare: merge, strip, materials, manifest.
  const prep = ['-I', join(here, 'prepare_hero.py'), dirname(folder), hero, '--content-root', addon, ...(forceMaterials ? ['--force-materials'] : [])]
  if (run(python, prep) !== 0) throw new Error(`prepare_hero.py failed on ${hero}`)

  // 2. Compile. The schema flag (platform.mjs) is required: the Modlock Tools
  //    compiler is built against a slightly different schema and aborts without it.
  //    All of a hero's files at once (one Proton start on Linux); any that
  //    didn't build is compiled again on its own, to show why.
  const rels = manifestOf(hero).compile
  const startedAt = Date.now() - 2000
  compileMany(rels.map((rel) => join(addon, ...rel.split('/'))))
  for (const rel of rels) {
    const built = join(gameAddon, ...rel.split('/')) + '_c'
    if (existsSync(built) && statSync(built).mtimeMs >= startedAt) {
      console.log(`  compiled ${rel}`)
      continue
    }
    let log
    try {
      log = compile(join(addon, ...rel.split('/')))
    } catch (e) {
      log = String(e.stdout ?? '') + String(e.stderr ?? '') || String(e.message)
    }
    if (existsSync(built) && statSync(built).mtimeMs >= startedAt) {
      console.log(`  compiled ${rel}`)
      continue
    }
    failed.push(rel)
    console.log(red(`  FAILED ${rel}`))
    for (const l of log.split(/\r?\n/).filter(Boolean).slice(-15)) console.log(`    ${l}`)
  }
}
if (failed.length) throw new Error(`resourcecompiler failed on: ${failed.join(', ')}`)

// 3. The catalogue the mod's code reads model paths and sequences from.
if (run(node, [join(root, 'scripts', 'catalog.mjs')]) !== 0) throw new Error('scripts/catalog.mjs failed')

// 3b. Every hero model is playable: a hero without code under heroes/ gets
//     scaffolded from Dota's data (its real kit as placeholders, /hero <name>),
//     and the ability icons it names are compiled into the mod.
//     new-hero.mjs leaves existing heroes alone. A failure here only warns.
for (const hero of heroes) {
  if (otherFolders[hero] || noScaffold) continue
  if (manifestOf(hero).models?.[hero]?.kind !== 'hero') continue
  if (run(node, [join(root, 'scripts', 'new-hero.mjs'), hero, '--from-dota']) !== 0)
    console.log(yellow(`  could not scaffold heroes/${hero} (see above); the model still built`))
}
run(node, [join(root, 'scripts', 'icons.mjs')])
// Each hero's Dota attack (melee or ranged, damage, pace, projectile), and the
// Dota particles the spells name (dotaFx paths under heroes/).
const heroOnly = heroes.filter((h) => !otherFolders[h])
if (heroOnly.length && run(node, [join(root, 'scripts', 'attacks.mjs'), ...heroOnly]) !== 0)
  console.log(yellow('  scripts/attacks.mjs failed; heroes keep their last attack data'))
if (run(node, [join(root, 'scripts', 'particles.mjs'), '--code']) !== 0)
  console.log(yellow('  scripts/particles.mjs failed; spells fall back to Deadlock effects'))
// The voice lines (--all): before the spell sounds, since they build the
// sound manifest those are added to.
if (all && run(node, [join(root, 'scripts', 'voice.mjs')]) !== 0) throw new Error('scripts/voice.mjs failed')
// And the Dota sounds the spells name (dotaSound).
if (run(node, [join(root, 'scripts', 'dotasounds.mjs')]) !== 0)
  console.log(yellow('  scripts/dotasounds.mjs failed; spells fall back to Deadlock sounds'))

// 3c. The mod itself (--all), which type-checks against the new catalogue.
if (all && run(modlock, ['build', root]) !== 0) throw new Error('modlock build failed')

// 4. Copy into the game and add the search path (idempotent).
if (!noMount && run(node, [join(root, 'scripts', 'mount.mjs'), 'mount']) !== 0)
  throw new Error('mount failed (is Deadlock open? close it, or build with --no-mount and mount later)')

// play.sh builds everything on its first run; this says it's been done.
if (all) {
  mkdirSync(join(root, '.cache'), { recursive: true })
  writeFileSync(join(root, '.cache', 'built-all.json'), JSON.stringify({ at: new Date().toISOString(), models: heroes }, null, 2) + '\n')
  console.log(cyan('Everything is built. Play with ./play.sh'))
}
