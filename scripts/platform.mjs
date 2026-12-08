// Where things are on this computer, Windows or Linux, for every build script:
// the modlock command, Modlock Tools, Steam's Deadlock and Dota 2, the
// exporter, and how to run Valve's resourcecompiler (a Windows program: on
// Linux it runs through Steam's Proton, as modlock runs its game server).
//
// Importing this sets DEADLOCK_DIR, DEADLOCK_VPK and DOTA_VPK in process.env
// when they aren't set, so the exporter and every script it starts find the
// games without Windows' default paths.
//
// Overrides (environment):
//   MODLOCK            the modlock command
//   MODLOCK_TOOLS_DIR  Modlock Tools (default ~/modlock-tools)
//   DEADLOCK_DIR, DEADLOCK_VPK, DOTA_VPK   the games, when Steam's libraries don't say
//   MODLOCK_PROTON     the Proton folder the compiler runs with on Linux (default: the newest installed)
//   INVOKER_PREFIX     the compiler's Wine prefix on Linux (default ~/.cache/invoker-deadlock/proton)
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'

export const isWindows = process.platform === 'win32'
export const root = join(import.meta.dirname, '..')
const home = homedir()

// --- modlock and Modlock Tools ------------------------------------------------

/** onPath finds a command on PATH, or undefined. */
function onPath(name) {
  for (const dir of (process.env.PATH ?? '').split(delimiter)) {
    if (!dir) continue
    for (const ext of isWindows ? ['.exe', '.cmd', ''] : ['']) {
      const file = join(dir, name + ext)
      try {
        if (statSync(file).isFile()) return file
      } catch {}
    }
  }
  return undefined
}

export const modlock =
  process.env.MODLOCK ||
  (isWindows
    ? join(process.env.LOCALAPPDATA ?? '', 'Programs', 'modlock', 'modlock.exe')
    : [join(home, '.local', 'bin', 'modlock')].find((f) => existsSync(f)) ?? onPath('modlock') ?? 'modlock')

export const toolsDir = process.env.MODLOCK_TOOLS_DIR || join(home, 'modlock-tools')
/** gameDir is the -game folder the compiler builds for. */
export const gameDir = join(toolsDir, 'game', 'citadel')
export const contentAddon = join(toolsDir, 'content', 'citadel_addons', 'invoker')
export const gameAddon = join(toolsDir, 'game', 'citadel_addons', 'invoker')
export const compilerExe = join(toolsDir, 'game', 'bin', 'win64', 'resourcecompiler.exe')

/** exporter is tools/dota-export, built by assets/build (dotnet build -o tools/dota-export/bin). */
export const exporter = join(root, 'tools', 'dota-export', 'bin', isWindows ? 'dota-export.exe' : 'dota-export')

// --- Steam ----------------------------------------------------------------------

/** steamRoots are the Steam installs this computer may have. */
function steamRoots() {
  if (isWindows) {
    const roots = []
    try {
      const out = execFileSync('reg', ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      const m = /SteamPath\s+REG_SZ\s+(.+)/.exec(out)
      if (m) roots.push(m[1].trim())
    } catch {}
    roots.push('C:\\Program Files (x86)\\Steam')
    return roots
  }
  return [
    join(home, '.local', 'share', 'Steam'),
    join(home, '.steam', 'steam'),
    join(home, '.steam', 'root'),
    join(home, '.var', 'app', 'com.valvesoftware.Steam', '.local', 'share', 'Steam'),
    join(home, 'snap', 'steam', 'common', '.local', 'share', 'Steam'),
  ]
}

let libraries
/** steamLibraries lists every Steam library folder (each holds steamapps/). */
export function steamLibraries() {
  if (libraries) return libraries
  const found = []
  for (const r of steamRoots()) {
    if (!existsSync(join(r, 'steamapps'))) continue
    found.push(r)
    try {
      const vdf = readFileSync(join(r, 'steamapps', 'libraryfolders.vdf'), 'utf8')
      for (const m of vdf.matchAll(/"path"\s+"([^"]+)"/g)) found.push(m[1].replace(/\\\\/g, '\\'))
    } catch {}
  }
  // The same library reached by two links counts once.
  const seen = new Set()
  libraries = found.filter((l) => {
    let key = isWindows ? l.toLowerCase() : l
    try {
      key = realpathSync(l)
    } catch {}
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  return libraries
}

/** steamApp returns the install folder of a Steam app (by its id), or undefined. */
export function steamApp(id) {
  for (const library of steamLibraries()) {
    try {
      const acf = readFileSync(join(library, 'steamapps', `appmanifest_${id}.acf`), 'utf8')
      const dir = /"installdir"\s+"([^"]+)"/.exec(acf)?.[1]
      if (dir) return join(library, 'steamapps', 'common', dir)
    } catch {}
  }
  return undefined
}

export const deadlockDir =
  process.env.DEADLOCK_DIR || steamApp('1422450') || (isWindows ? 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Deadlock' : join(home, '.local', 'share', 'Steam', 'steamapps', 'common', 'Deadlock'))
export const deadlockVpk = process.env.DEADLOCK_VPK || join(deadlockDir, 'game', 'citadel', 'pak01_dir.vpk')
const dotaDir = steamApp('570') || (isWindows ? 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\dota 2 beta' : join(home, '.local', 'share', 'Steam', 'steamapps', 'common', 'dota 2 beta'))
export const dotaVpk = process.env.DOTA_VPK || join(dotaDir, 'game', 'dota', 'pak01_dir.vpk')

process.env.DEADLOCK_DIR ||= deadlockDir
process.env.DEADLOCK_VPK ||= deadlockVpk
process.env.DOTA_VPK ||= dotaVpk

/** deadlockRunning says whether the game (or a modlock server) is running. */
export function deadlockRunning() {
  try {
    if (isWindows) {
      const out = execFileSync('tasklist', ['/fo', 'csv', '/nh'], { encoding: 'utf8' })
      return /"(deadlock|modlock-host)\.exe"/i.test(out)
    }
    const out = execFileSync('ps', ['-eo', 'args'], { encoding: 'utf8' })
    return /(^|[\\/ ])(deadlock|modlock-host)\.exe\b/im.test(out)
  } catch {
    return false
  }
}

// --- The resource compiler ------------------------------------------------------

/** windowsPath names a Linux path as Wine's Z: drive sees it. */
export function windowsPath(path) {
  return isWindows || !path.startsWith('/') ? path : 'Z:' + path.replace(/\//g, '\\')
}

function protonVersion(name) {
  const parts = name.split(' ')[0].split('.')
  return parts.every((p) => /^\d+$/.test(p)) ? parts.map(Number) : undefined
}

/**
 * locateProton returns the Proton folder and the run script of the Steam
 * Linux Runtime it needs ('' for none), or throws saying what to install.
 * It changes nothing (release/setup.sh checks with it).
 */
export function locateProton() {
  let dir = process.env.MODLOCK_PROTON
  if (!dir) {
    const found = []
    for (const library of steamLibraries()) {
      const common = join(library, 'steamapps', 'common')
      let names = []
      try {
        names = readdirSync(common)
      } catch {}
      for (const n of names) {
        if (!n.startsWith('Proton ') || !existsSync(join(common, n, 'proton'))) continue
        const v = protonVersion(n.slice('Proton '.length))
        if (v || n === 'Proton - Experimental') found.push({ dir: join(common, n), v: v ?? [] })
      }
    }
    found.sort((a, b) => {
      for (let i = 0; i < Math.max(a.v.length, b.v.length); i++) if ((a.v[i] ?? -1) !== (b.v[i] ?? -1)) return (b.v[i] ?? -1) - (a.v[i] ?? -1)
      return 0
    })
    dir = found[0]?.dir
  }
  if (!dir) throw new Error('cannot find Proton: install "Proton - Experimental" in Steam (Library > Tools), or set MODLOCK_PROTON')
  // The Steam Linux Runtime it asks for, as Steam (and modlock) start it in.
  let runtime = ''
  try {
    const app = /"require_tool_appid"\s+"(\d+)"/.exec(readFileSync(join(dir, 'toolmanifest.vdf'), 'utf8'))?.[1]
    if (app) {
      const rt = steamApp(app)
      if (!rt || !existsSync(join(rt, 'run'))) throw new Error(`cannot find the Steam Linux Runtime Proton needs (app ${app}); launch Deadlock through Steam once`)
      runtime = join(rt, 'run')
    }
  } catch (e) {
    if (!/ENOENT/.test(String(e))) throw e
  }
  return { dir, runtime }
}

let proton
/** findProton returns the Proton the compiler runs with, its runtime, and the prefix, set up (Linux). */
function findProton() {
  if (proton) return proton
  const { dir, runtime } = locateProton()
  const prefix = process.env.INVOKER_PREFIX || join(process.env.XDG_CACHE_HOME || join(home, '.cache'), 'invoker-deadlock', 'proton')
  const steam = steamRoots().find((r) => existsSync(join(r, 'steamapps'))) ?? ''
  const env = {
    ...process.env,
    STEAM_COMPAT_CLIENT_INSTALL_PATH: steam,
    STEAM_COMPAT_DATA_PATH: prefix,
    STEAM_COMPAT_APP_ID: '1422450',
    SteamAppId: '1422450',
    SteamGameId: '1422450',
    WINEDEBUG: '-all',
    // The compiler needs no GPU; modlock-sdk's own compile checks run it on WineD3D.
    PROTON_USE_WINED3D: '1',
  }
  const script = (...args) => (runtime ? [runtime, ['--', join(dir, 'proton'), ...args]] : [join(dir, 'proton'), args])
  // A prefix is ready once Proton has copied the Steam client into it (its last setup step).
  if (!existsSync(join(prefix, 'pfx', 'drive_c', 'Program Files (x86)', 'Steam', 'steamclient64.dll'))) {
    mkdirSync(prefix, { recursive: true })
    console.log(`setting up the compiler's Proton prefix in ${prefix} (once)`)
    const [cmd, args] = script('getcompatpath', '/')
    const r = spawnSync(cmd, args, { env, encoding: 'utf8' })
    if (r.status !== 0) throw new Error(`setting up the Proton prefix failed: ${r.stderr || r.stdout}`)
  }
  proton = { dir, prefix, env, script }
  return proton
}

/** compilerCommand returns [command, args, env] that run resourcecompiler.exe with args. */
export function compilerCommand(args) {
  if (isWindows) return [compilerExe, args, process.env]
  const p = findProton()
  const [cmd, rest] = p.script('runinprefix', windowsPath(compilerExe), ...args.map((a) => (a.startsWith('/') ? windowsPath(a) : a)))
  return [cmd, rest, p.env]
}

/**
 * compile runs Valve's resourcecompiler on one source file (models, materials,
 * textures, particles, sounds), building into game/ beside content/. Like
 * execFileSync it returns the output and throws on a non-zero exit, with the
 * output on the error's stdout and stderr; the compiler also exits non-zero on
 * warnings, so callers check for the built file. opts.game replaces the -game
 * folder.
 */
export function compile(src, opts = {}) {
  if (!existsSync(compilerExe)) throw new Error(`no resourcecompiler at ${compilerExe}: install Modlock Tools (see README, Linux)`)
  const args = ['-danger_mode_ignore_schema_mismatches', '-game', opts.game ?? gameDir, '-i', src, '-nop4', '-f']
  const [cmd, rest, env] = compilerCommand(args)
  return execFileSync(cmd, rest, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26, cwd: dirname(compilerExe) })
}

/**
 * compileMany compiles many source files. On Linux it writes them into one
 * batch file and runs it with a single Proton start: each run of the compiler
 * through Proton otherwise costs ~2 s of container and Wine start-up, which
 * dominated the first full build (2026-12-07). Nothing is returned: like the
 * callers of compile, check for the built files. opts.game replaces the -game
 * folder; opts.label prints progress ("<label>: compiled N/M"); opts.chunk is
 * files per Proton start (100).
 */
export function compileMany(srcs, opts = {}) {
  if (srcs.length === 0) return
  if (isWindows) {
    for (const s of srcs) {
      try {
        compile(s, opts)
      } catch {}
    }
    return
  }
  if (!existsSync(compilerExe)) throw new Error(`no resourcecompiler at ${compilerExe}: install Modlock Tools (see README, Linux)`)
  const p = findProton()
  const dir = join(p.prefix, 'batches')
  mkdirSync(dir, { recursive: true })
  const bat = join(dir, `compile-${process.pid}.bat`)
  const chunk = opts.chunk ?? 100
  const game = windowsPath(opts.game ?? gameDir)
  for (let i = 0; i < srcs.length; i += chunk) {
    const part = srcs.slice(i, i + chunk)
    const lines = part.map((s) => `"${windowsPath(compilerExe)}" -danger_mode_ignore_schema_mismatches -game "${game}" -i "${windowsPath(s)}" -nop4 -f >NUL 2>&1`)
    writeFileSync(bat, ['@echo off', ...lines, ''].join('\r\n'))
    const [cmd, args] = p.script('runinprefix', 'cmd', '/d', '/c', windowsPath(bat))
    spawnSync(cmd, args, { env: p.env, stdio: 'ignore', cwd: dirname(compilerExe) })
    if (opts.label) console.log(`${opts.label}: compiled ${Math.min(i + chunk, srcs.length)}/${srcs.length}`)
  }
  rmSync(bat, { force: true })
}
