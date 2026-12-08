// Builds the downloads players get, for Windows and Linux:
//   dist/InvokerDeadlock-<version>-windows.zip
//   dist/InvokerDeadlock-<version>-linux.tar.gz
//
//   node scripts/release.mjs                 both
//   node scripts/release.mjs linux           one of them (windows, linux)
//
// Each holds the mod's code, the build scripts, the Dota exporter (built
// self-contained for that system, so players need no .NET) and the launchers:
// Windows gets setup.ps1 and the .cmd files, Linux setup.sh and the .sh files.
// No Valve file goes in: players build those from their own Dota 2, and the
// check at the end refuses the archive if any model, texture, particle or
// sound slipped in. Needs dotnet, and bsdtar (libarchive) for the zip off
// Windows (Windows' own tar.exe is bsdtar).
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, extname, join, relative } from 'node:path'
import { contentAddon, isWindows, modlock, root } from './platform.mjs'

const targets = process.argv.slice(2).length ? process.argv.slice(2) : ['windows', 'linux']
for (const t of targets) if (!['windows', 'linux'].includes(t)) throw new Error(`unknown target ${t}: windows or linux`)

const version = JSON.parse(readFileSync(join(root, 'mod.json'), 'utf8')).version
const modlockVersion = /v\d+\.\d+\.\d+/.exec(execFileSync(modlock, ['--version'], { encoding: 'utf8' }))?.[0]
if (!modlockVersion) throw new Error('could not read the modlock version')

// The model folders assets/build.mjs prepared on this PC (tiny_01 sorts before
// tiny_04, which borrows its tree), then the lane creeps and Roshan
// (build.mjs otherFolders), which live outside models/heroes.
const prepared = (dir) =>
  existsSync(dir) ? readdirSync(dir).filter((n) => existsSync(join(dir, n, '.prepared.json'))).sort() : []
const models = [
  ...prepared(join(contentAddon, 'models', 'heroes')),
  ...prepared(join(contentAddon, 'models', 'creeps', 'lane_creeps')),
  ...(existsSync(join(contentAddon, 'models', 'creeps', 'roshan', '.prepared.json')) ? ['roshan'] : []),
]
if (models.length === 0) throw new Error(`no built models under ${contentAddon}: build the heroes first (node assets/build.mjs)`)
const roster = /heroes: readonly HeroDefinition\[\] = \[([^\]]+)\]/.exec(readFileSync(join(root, 'heroes', 'index.ts'), 'utf8'))?.[1] ?? ''
const heroCount = roster.split(',').filter((s) => s.trim()).length

const dist = join(root, 'dist')
const say = (t) => console.log(`==> ${t}`)

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', cwd: root, ...opts })
  if (r.error) throw new Error(`${cmd}: ${r.error.message}`)
  if (r.status !== 0) throw new Error(`${cmd} ${args.slice(0, 2).join(' ')} failed (exit code ${r.status})`)
}

function* filesUnder(dir) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) yield* filesUnder(p)
    else yield p
  }
}

for (const target of targets) {
  const win = target === 'windows'
  const name = `InvokerDeadlock-${version}-${target}`
  const stageRoot = join(dist, 'stage')
  const stage = join(stageRoot, name)
  rmSync(stageRoot, { recursive: true, force: true })
  const modDir = join(stage, 'mod')
  mkdirSync(modDir, { recursive: true })

  say(`${target}: exporter (self-contained)`)
  const exporterOut = join(dist, `exporter-${target}`)
  const rid = win ? 'win-x64' : 'linux-x64'
  run('dotnet', ['publish', join('tools', 'dota-export', 'dota-export.csproj'), '-c', 'Release', '-r', rid, '--self-contained',
    '-p:PublishSingleFile=true', '-p:IncludeNativeLibrariesForSelfExtract=true', '-p:DebugType=none', '-o', exporterOut, '-v', 'quiet'])
  // publish leaves its intermediate build beside the dev exporter; it isn't needed.
  rmSync(join(root, 'tools', 'dota-export', 'bin', 'Release'), { recursive: true, force: true })
  const exeName = win ? 'dota-export.exe' : 'dota-export'

  say(`${target}: mod files`)
  for (const f of ['main.ts', 'mod.json', 'tsconfig.json']) copyFileSync(join(root, f), join(modDir, f))
  for (const d of ['core', 'heroes', 'hud', 'mobs', 'world', 'test', 'scripts', 'cinema', 'bots', 'items', join('content', 'layout')]) {
    if (existsSync(join(root, d))) cpSync(join(root, d), join(modDir, d), { recursive: true })
  }
  mkdirSync(join(modDir, 'assets'), { recursive: true })
  mkdirSync(join(modDir, 'release'), { recursive: true })
  mkdirSync(join(modDir, 'tools', 'dota-export', 'bin'), { recursive: true })
  for (const f of ['build.ps1', 'build.mjs', 'prepare_hero.py', 'README.md']) copyFileSync(join(root, 'assets', f), join(modDir, 'assets', f))
  const setupFiles = win ? ['setup.ps1'] : ['setup.sh', 'launch.sh']
  for (const f of setupFiles) copyFileSync(join(root, 'release', f), join(modDir, 'release', f))
  copyFileSync(join(exporterOut, exeName), join(modDir, 'tools', 'dota-export', 'bin', exeName))
  for (const f of filesUnder(modDir)) if (f.includes('__pycache__')) rmSync(f, { force: true })
  const launchers = win
    ? ['Play.cmd', 'Host for friends.cmd', 'Join a friend.cmd', 'Remove from Deadlock.cmd', 'README.txt'].map((f) => join(root, 'release', f))
    : readdirSync(join(root, 'release', 'linux')).map((f) => join(root, 'release', 'linux', f))
  for (const f of launchers) copyFileSync(f, join(stage, basename(f)))
  writeFileSync(
    join(modDir, 'release', 'release.json'),
    JSON.stringify({ version, modlock: modlockVersion, heroes: heroCount, models }, null, 2) + '\n',
  )
  if (!win) {
    for (const f of [...readdirSync(stage).map((n) => join(stage, n)), ...setupFiles.map((f) => join(modDir, 'release', f)), join(modDir, 'tools', 'dota-export', 'bin', exeName)])
      if (existsSync(f) && (f.endsWith('.sh') || f.endsWith(exeName))) chmodSync(f, 0o755)
  }

  say(`${target}: checking for Valve files`)
  // Code, scripts and text only (plus the exporter, which is ours).
  const allowed = new Set(['.ts', '.tsx', '.mjs', '.ps1', '.sh', '.py', '.json', '.md', '.txt', '.cmd', '.xml'])
  const bad = [...filesUnder(stage)].filter((f) => basename(f) !== exeName && !allowed.has(extname(f).toLowerCase()))
  if (bad.length) {
    for (const f of bad) console.log(`  not allowed: ${relative(stage, f)}`)
    throw new Error('the release holds files that are not code; nothing was archived')
  }
  if (existsSync(join(modDir, 'content', 'images'))) throw new Error('content/images (Dota icons) must not ship')

  const archive = join(dist, win ? `${name}.zip` : `${name}.tar.gz`)
  rmSync(archive, { force: true })
  if (win) {
    // bsdtar writes zips; GNU tar doesn't.
    const tar = isWindows ? 'tar' : 'bsdtar'
    run(tar, ['-a', '-cf', archive, '-C', stageRoot, name])
  } else {
    // A tarball keeps the launchers executable (a zip unpacked on Linux may not).
    run('tar', ['-czf', archive, '-C', stageRoot, name])
  }
  const files = [...filesUnder(stage)].length
  const mb = (statSync(archive).size / 1048576).toFixed(0)
  console.log(`==> ${archive} (${mb} MB, ${files} files, ${heroCount} heroes from ${models.length} model folders, modlock ${modlockVersion})`)
}
rmSync(join(dist, 'stage'), { recursive: true, force: true })
