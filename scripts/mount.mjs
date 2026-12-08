// Mounts the compiled Invoker addon in the local Deadlock install, so the
// local Modlock server and your game both find models/heroes/invoker/... at the
// paths the compiled model and materials were built with.
//
//   node scripts/mount.mjs          copy the addon and add the search path
//   node scripts/mount.mjs unmount  remove the search path (files stay)
//   node scripts/mount.mjs status   show what is mounted
//
// Why not Modlock's content/ folder? Modlock moves content under
// models/<slug>-<digest>/ and does not rewrite paths inside compiled files, so
// the compiled invoker model would look for its materials in the wrong place.
// A mod can't contain its own digest, so a separate mount is the way for now.
//
// Sounds (sounds/, soundevents/) go into an archive, invoker_local/pak01_dir.vpk,
// which the engine mounts with the folder (as Modlock's own dev mount does).
// Deadlock streams every sound from its archives; loose, our voice lines
// loaded without an error but played only a click.
//
// The block uses the same marker format Modlock's own `modlock dev` mount uses
// (// NAME BEGIN ... // NAME END), so the two coexist and either can be removed
// without touching the other.
import { execFileSync } from 'node:child_process'
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { deadlockDir as deadlock, deadlockRunning, gameAddon, isWindows, modlock } from './platform.mjs'

const addon = process.env.INVOKER_ADDON ?? gameAddon
const mountDir = 'citadel/invoker_local'
const name = 'INVOKER LOCAL'
const gameinfo = join(deadlock, 'game', 'citadel', 'gameinfo.gi')
const target = join(deadlock, 'game', ...mountDir.split('/'))

const begin = `// ${name} BEGIN`
const end = `// ${name} END`

/** unmounted returns the file without our block (marker lines and what lies between). */
function unmounted(text) {
  const lines = text.split(/(?<=\n)/)
  const out = []
  let inside = false
  for (const line of lines) {
    const t = line.trim()
    if (t === begin) inside = true
    else if (t === end) inside = false
    else if (!inside) out.push(line)
  }
  return out.join('')
}

/** mounted returns the file with our block ahead of the first `Game` search path. */
function mounted(text) {
  const clean = unmounted(text)
  const nl = clean.includes('\r\n') ? '\r\n' : '\n'
  const lines = clean.split(/(?<=\n)/)
  const search = lines.findIndex((l) => /^\s*SearchPaths\s*$/i.test(l.replace(/\r?\n$/, '')))
  if (search < 0) throw new Error('gameinfo.gi has no SearchPaths section')
  let first = -1
  for (let i = search + 1; i < lines.length; i++) {
    if (/^\s*Game\s+\S/i.test(lines[i])) {
      first = i
      break
    }
  }
  if (first < 0) throw new Error('gameinfo.gi has no Game search path')
  // Go above any tool marker comments directly over the first Game path, as
  // Modlock does, so blocks stack instead of splitting each other.
  while (first - 1 > search && /^\s*\/\/.*(BEGIN|END)\s*$/.test(lines[first - 1])) first--
  // Name Mod and Write explicitly, or the engine would take them from our path.
  const block = [
    `\t\t\t${begin}`,
    `\t\t\tGame\t\t\t${mountDir}`,
    `\t\t\tMod\t\t\t"citadel"`,
    `\t\t\tWrite\t\t\t"citadel"`,
    `\t\t\t${end}`,
  ]
    .map((l) => l + nl)
    .join('')
  return lines.slice(0, first).join('') + block + lines.slice(first).join('')
}

const verb = process.argv[2] ?? 'mount'
const text = readFileSync(gameinfo, 'utf8')

if (verb === 'status') {
  console.log(text.includes(begin) ? `mounted: ${mountDir}` : 'not mounted')
  console.log(existsSync(target) ? `files: ${target}` : 'files: (none copied yet)')
} else if (verb === 'unmount') {
  writeFileSync(gameinfo, unmounted(text))
  console.log(`removed the ${name} search path from ${gameinfo}`)
} else if (verb === 'mount') {
  if (!existsSync(join(addon, 'models', 'heroes', 'invoker', 'invoker_full.vmdl_c'))) {
    throw new Error(`no compiled invoker_full.vmdl_c under ${addon}; run node assets/build.mjs first`)
  }
  // Linux lets a folder be replaced while the game has files in it open, so
  // check for the game itself (Windows refuses the rename below instead).
  if (!isWindows && deadlockRunning()) {
    console.error('mount: Deadlock or a modlock server is running. Close it, then mount again. Nothing was changed.')
    process.exit(1)
  }
  // Keep one backup of the file as Steam shipped it.
  const backup = gameinfo + '.before-invoker'
  if (!existsSync(backup)) copyFileSync(gameinfo, backup)
  // Replace the copied files with the current compiled addon. Move the old
  // copy aside first: Windows refuses to rename a folder while a file in it
  // is open, so a running game or server stops the mount here with nothing
  // touched. Deleting in place instead got halfway (2026-12-01: a running
  // modlock dev held pak01_dir.vpk) and left the mount missing its models.
  const old = target + '.old'
  rmSync(old, { recursive: true, force: true })
  if (existsSync(target)) {
    try {
      renameSync(target, old)
    } catch {
      console.error(`mount: ${target} is in use. Close Deadlock and any modlock dev or self-test server, then mount again. Nothing was changed.`)
      process.exit(1)
    }
  }
  cpSync(addon, target, { recursive: true })
  rmSync(old, { recursive: true, force: true })
  packSounds()
  writeFileSync(gameinfo, mounted(text))
  console.log(`copied ${addon}\n    -> ${target}\nmounted ${mountDir} in ${gameinfo}`)
} else {
  console.error('usage: node scripts/mount.mjs [mount|unmount|status]')
  process.exit(2)
}

/** packSounds moves the copied sounds and sound events into target/pak01_dir.vpk. */
function packSounds() {
  const dirs = ['sounds', 'soundevents'].filter((d) => existsSync(join(target, d)))
  if (dirs.length === 0) return
  const stage = join(import.meta.dirname, '..', '.cache', 'sound_vpk')
  rmSync(stage, { recursive: true, force: true })
  mkdirSync(stage, { recursive: true })
  for (const d of dirs) renameSync(join(target, d), join(stage, d))
  execFileSync(modlock, ['vpk', 'pack', stage, join(target, 'pak01_dir.vpk')], { stdio: 'pipe' })
  rmSync(stage, { recursive: true, force: true })
  console.log(`packed ${dirs.join(' and ')} into ${join(target, 'pak01_dir.vpk')}`)
}
