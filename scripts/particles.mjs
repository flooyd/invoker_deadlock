// Imports Dota particle systems into the mod: export from Dota's pak, make them
// compile for Deadlock, compile, and list what compiled in core/particles.gen.ts.
//
//   node scripts/particles.mjs particles/units/heroes/hero_puck/puck_base_attack.vpcf ...
//   node scripts/particles.mjs --code       every dotaFx('...') and dotaOnly('...') path named in the code
//   node scripts/particles.mjs --list       what compiled so far
//
// Each named particle comes with everything it references (children, textures).
// tools/dota-export `export` skips files Deadlock already ships at the same path
// (most of materials/particle/), so nothing of Deadlock's is shadowed.
//
// Fixes before compiling (NOTES.md, "Dota particles"):
//   - m_nBehaviorVersion below 5 (or none, which means 0) is raised to 5:
//     Deadlock's compiler refuses older ones.
//   - Textures Deadlock lacks are compiled too. Some Dota textures exist only
//     pre-baked (x_color_tga_1a2b3c4d.vtex) and don't decompile; a material that
//     needs one gets its PNG decoded from the compiled texture instead.
//   - Materials on Dota's projected_dota.vfx (ground rings: Crystal Nova, Thunder
//     Clap) are rewritten for Deadlock's projected_decals.vfx. Without that they
//     don't compile and the ring draws as black geometry.
//   - Models a particle draws (Pudge's hook, Sprout's and Teleportation's trees)
//     are exported, their materials converted, and compiled. Without that they
//     draw as the red ERROR model.
//
// Output: ~/modlock-tools/game/citadel_addons/invoker/particles/... (mounted as
// citadel/invoker_local by scripts/mount.mjs, like the models), so they load at
// their Dota paths. New particles need a mount and a modlock dev restart (precache).
// Valve's files: they stay out of git; core/particles.gen.ts holds only paths.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const sdk = join(process.env.MODLOCK_TOOLS_DIR || join(homedir(), 'modlock-tools'))
const content = join(sdk, 'content', 'citadel_addons', 'invoker')
const game = join(sdk, 'game', 'citadel_addons', 'invoker')
const compiler = join(sdk, 'game', 'bin', 'win64', 'resourcecompiler.exe')
const exporter = join(root, 'tools', 'dota-export', 'bin', 'dota-export.exe')
const gen = join(root, 'core', 'particles.gen.ts')

function* files(dir, test) {
  if (!existsSync(dir)) return
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* files(p, test)
    else if (test(name)) yield p
  }
}


const gameDir = join(sdk, 'game', 'citadel')
function compile(src) {
  execFileSync(compiler, ['-danger_mode_ignore_schema_mismatches', '-game', gameDir, '-i', src, '-nop4', '-f'], { stdio: 'pipe' })
}
function exporterRun(args) {
  try {
    return execFileSync(exporter, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  } catch (e) {
    return String(e.stdout ?? '')
  }
}

// Deadlock's own files, by path (cached): never compile a copy of one, or it
// shadows Deadlock's when mounted (models/particle/sphere.vmdl did).
const deadlockPak = process.env.DEADLOCK_VPK ?? 'C:/Program Files (x86)/Steam/steamapps/common/Deadlock/game/citadel/pak01_dir.vpk'
let deadlockFiles
function deadlockHas(path) {
  if (!deadlockFiles) {
    const cache = join(root, '.cache', 'deadlock_paths.txt')
    if (!existsSync(cache) || statSync(cache).mtimeMs < statSync(deadlockPak).mtimeMs) {
      const modlock = join(process.env.LOCALAPPDATA ?? '', 'Programs', 'modlock', 'modlock.exe')
      const listing = execFileSync(modlock, ['vpk', 'list', deadlockPak], { encoding: 'utf8', maxBuffer: 1 << 28 })
      mkdirSync(join(root, '.cache'), { recursive: true })
      writeFileSync(cache, listing.split(/\r?\n/).map((l) => l.trim().split(/\s+/).pop() ?? '').filter(Boolean).join('\n'))
    }
    deadlockFiles = new Set(readFileSync(cache, 'utf8').split('\n'))
  }
  return deadlockFiles.has(path.replaceAll('\\', '/'))
}

/** particleModels lists the models the exported particles draw (models/...vmdl) that Deadlock lacks. */
function particleModels() {
  const found = new Set()
  for (const f of files(join(content, 'particles'), (n) => n.endsWith('.vpcf'))) {
    // Not m_previewModel: the particle editor's preview (dust_impact shows
    // Juggernaut dying), which the game never loads.
    const text = readFileSync(f, 'utf8').replace(/^\s*m_previewModel\s*=.*$/gm, '')
    for (const m of text.matchAll(/models\/[\w/.\-@]+?\.vmdl\b/g)) found.add(m[0])
  }
  return [...found].filter((m) => !deadlockHas(m + '_c')).sort()
}

/**
 * overrideMaterials lists the materials particles put on the models they draw
 * (m_hOverrideMaterial), Deadlock's own left out. The export copies them as
 * Dota wrote them, which can be a Dota-only shader: Meat Shield's
 * status_shield_fleshheap is on global_lit_simple.vfx, didn't compile, and
 * the shield drew without it (seen 2026-12-01).
 */
function overrideMaterials() {
  const found = new Set()
  for (const f of files(join(content, 'particles'), (n) => n.endsWith('.vpcf'))) {
    for (const m of readFileSync(f, 'utf8').matchAll(/m_hOverrideMaterial = resource:"(materials\/[^"]+\.vmat)"/g)) found.add(m[1])
  }
  return [...found].filter((m) => !deadlockHas(m + '_c')).sort()
}

/** buildOverride converts an override material on a Dota-only shader to Deadlock's pbr (as model materials are) and compiles it. */
function buildOverride(mat) {
  const src = join(content, mat)
  if (existsSync(join(game, mat + '_c'))) return
  const shader = existsSync(src) ? /"shader"\s+"([^"]+)"/.exec(readFileSync(src, 'utf8'))?.[1] : undefined
  if (shader !== 'pbr.vfx' && !/^(spritecard|projected_decals|cables)/.test(shader ?? '')) exporterRun(['convert', content, '--force', mat])
  try {
    compile(src)
    console.log(`material ${mat} (override, was ${shader ?? 'not exported'})`)
  } catch (e) {
    const log = String(e.stdout ?? '') + String(e.stderr ?? '')
    console.log(`FAILED ${mat}: ${(log.split('\n').find((l) => /ERROR/.test(l)) ?? 'compile failed').trim()}`)
  }
}

/** buildModel exports a particle's model, converts its materials and compiles it, once. */
/**
 * showDefaultBody drops an "empty" first choice from a model's "default" body
 * group, so the model shows its mesh. The export writes Dota's trees that way
 * (tree_oak_01: empty, tree, inspector), and a prop or particle draws choice
 * 0: Sprout's oaks were invisible but solid (2026-12-01). It rewrites the
 * source only when it changes, which makes buildModel compile it again.
 */
function showDefaultBody(src) {
  if (!existsSync(src)) return
  const text = readFileSync(src, 'utf8')
  const fixed = text.replace(
    /(name\s*=\s*"default"\s*children\s*=\s*\[\s*)\{\s*_class\s*=\s*"BodyGroupChoice"\s*name\s*=\s*"empty"\s*meshes\s*=\s*\[\s*\]\s*\},\s*/,
    '$1',
  )
  if (fixed !== text) {
    writeFileSync(src, fixed)
    console.log(`fixed   ${src.slice(content.length + 1).replace(/\\/g, '/')} (default body group showed nothing)`)
  }
}

function buildModel(model) {
  const src = join(content, model)
  const built = join(game, model + '_c')
  showDefaultBody(src)
  if (existsSync(built) && existsSync(src) && statSync(built).mtimeMs >= statSync(src).mtimeMs) return
  if (!existsSync(src)) exporterRun(['export-model', content, model + '_c'])
  if (!existsSync(src)) {
    console.log(`MISSING ${model} (not in Dota's pak)`)
    return
  }
  // Materials: named in the .vmdl, or inside its mesh .dmx files.
  const text = readFileSync(src, 'utf8')
  const mats = new Set(text.match(/materials\/[\w/.\-]+?\.vmat/g) ?? [])
  for (const d of text.match(/[\w/.\-@]+?\.dmx/g) ?? []) {
    const dmx = join(content, d)
    if (!existsSync(dmx)) continue
    for (const m of readFileSync(dmx, 'latin1').match(/materials\/[\w/.\-]+?\.vmat/g) ?? []) mats.add(m)
  }
  const todo = [...mats].filter((m) => !existsSync(join(content, m)))
  if (todo.length) exporterRun(['convert', content, ...todo])
  try {
    compile(src)
    console.log(`model   ${model} (${mats.size} materials)`)
  } catch (e) {
    const log = String(e.stdout ?? '') + String(e.stderr ?? '')
    console.log(`FAILED ${model}: ${(log.split('\n').find((l) => /ERROR/.test(l)) ?? 'compile failed').trim()}`)
  }
}

/**
 * fixMaterial rewrites a material on projected_dota.vfx (Dota only) for
 * Deadlock's projected_decals.vfx, decoding PNGs the export couldn't write
 * from the compiled textures. Additive rings become pure glow (self-illum,
 * no albedo), the way they look in Dota; others are plain decals.
 */
function fixMaterial(src, rel) {
  const text = readFileSync(src, 'utf8')
  const shader = /"shader"\s+"([^"]+)"/.exec(text)?.[1]
  const get = (key) => new RegExp(`"${key}"[ \\t]+"([^"]*)"`).exec(text)?.[1]
  // ...or one this script already rewrote, so a change to fixIce reaches it.
  if (shader === 'ice_surface_dota.vfx' || text.startsWith(iceMark)) return fixIce(src, rel, get)
  if (shader !== 'projected_dota.vfx') return
  const colorPng = get('TextureColor')
  const compiled = get('g_tColor')
  if (colorPng && !existsSync(join(content, colorPng)) && compiled) {
    exporterRun(['png', compiled.replace(/\.vtex$/, '.vtex_c'), join(content, colorPng)])
  }
  if (!colorPng || !existsSync(join(content, colorPng))) {
    console.log(`FAILED ${rel}: no texture for its projected ring`)
    return
  }
  const additive = get('F_ADDITIVE_BLENDING') === '1'
  const out = `// Rewritten by scripts/particles.mjs from Dota's projected_dota.vfx (${additive ? 'additive' : 'blended'}).
"Layer0"
{
	"shader"	"projected_decals.vfx"
	"g_bCutoff"	"0"
	"g_flAlbedoOpacity"	"${additive ? '0.000' : '1.000'}"
	"g_flNormalOpacity"	"0.000"
	"g_flRoughMetalEmitOpacity"	"1.000"
	"g_flOpacityScale"	"1.000"
	"g_flSelfIllumScale"	"${additive ? '2.000' : '0.000'}"
	"g_flSlopeFade"	"1.000"
	"g_flSlopeFadeSharpness"	"1.000"
	"TextureColor"	"${colorPng}"
${additive ? `	"TextureSelfIllumMask"	"${colorPng}"\n` : ''}}
`
  writeFileSync(src, out)
  try {
    compile(src)
    console.log(`fixed   ${rel} (projected_dota -> projected_decals)`)
  } catch {
    console.log(`FAILED ${rel} (projected_decals)`)
  }
}

const iceMark = "// Rewritten by scripts/particles.mjs from Dota's ice_surface_dota.vfx."

/**
 * fixIce rewrites Dota's ice_surface_dota.vfx (refractive ice, which Ice
 * Wall's metaball blobs use) for Deadlock's pbr.vfx. Without it the material
 * doesn't compile and the blobs draw as red wireframes.
 *
 * Dota's ice is clear: it refracts the street behind it, with a heavy bump,
 * an environment map and hot specular. pbr.vfx can't refract, so this is
 * Deadlock's nearest look, Viscous's translucent goo blob
 * (materials/particle/blobs/viscous_blob_transluscent.vmat, which even uses
 * Dota's ice_surface_normal), in ice colours: see-through, bumpy, glossy,
 * with only a faint glow. The first try, opaque and glowing, drew a smooth
 * pale-blue blob in game (NOTES.md, Ice Wall).
 */
function fixIce(src, rel, get) {
  const textures = []
  for (const [png, vtex] of [
    [get('TextureColor') ?? get('TextureColor1'), get('g_tColorTranslucency')],
    [get('TextureNormal') ?? get('TextureNormal1'), get('g_tNormalSpecularMask')],
  ]) {
    if (png && !existsSync(join(content, png)) && vtex) exporterRun(['png', vtex.replace(/\.vtex$/, '.vtex_c'), join(content, png)])
    textures.push(png && existsSync(join(content, png)) ? png : undefined)
  }
  const [color, normal] = textures
  if (!color) {
    console.log(`FAILED ${rel}: no colour texture for its ice`)
    return
  }
  // The wall's ice must be clear: Dota's shards (invoker_ice_wall_icicle,
  // ice_shards.vmdl) stand inside the blobs and show through them. Opacity
  // 0.6 (2026-12-01) drew a white snowbank that buried them. Tint: Dota's
  // g_vInteriorLightTint (0.52 0.71 1). No self-illum: it turned the ice milky.
  const out = `${iceMark}
"Layer0"
{
	"shader"	"pbr.vfx"
	"F_TRANSLUCENT"	"1"
	"F_USE_NPR_LIGHTING"	"1"
	"TextureColor1"	"${color}"
	"g_vColorTint1"	"[0.520000 0.710000 1.000000 0.000000]"
	"TextureTranslucency1"	"[0.300000 0.300000 0.300000 0.000000]"
${normal ? `	"TextureNormal1"	"${normal}"\n` : ''}	"TextureRoughness1"	"[0.030000 0.030000 0.030000 0.000000]"
	"TextureMetalness1"	"[0.000000 0.000000 0.000000 0.000000]"
}
`
  writeFileSync(src, out)
  try {
    compile(src)
  } catch {
    // warnings exit non-zero too; the compiled file decides
  }
  console.log(existsSync(join(game, rel + '_c')) ? `fixed   ${rel} (ice_surface_dota -> pbr)` : `FAILED ${rel} (pbr)`)
}

const args = process.argv.slice(2)
let wanted = args.filter((a) => !a.startsWith('--'))
/**
 * codeModels are Dota props the code places itself (Hex's frog:
 * declare('models/props_gameplay/frog.vmdl')), built like a particle's
 * models. Heroes and creeps are assets/build.ps1's.
 */
const codeModels = new Set()
if (args.includes('--code')) {
  for (const dir of ['heroes', 'core', 'mobs', 'world', 'cinema', 'items']) {
    for (const f of files(join(root, dir), (n) => /\.tsx?$/.test(n) && !n.endsWith('.gen.ts'))) {
      const text = readFileSync(f, 'utf8')
      for (const m of text.matchAll(/dota(?:Fx|Only)\(\s*'([^']+\.vpcf)'/g)) wanted.push(m[1])
      for (const m of text.matchAll(/declare\(\s*'(models\/props_[^']+\.vmdl)'/g)) if (!deadlockHas(m[1] + '_c')) codeModels.add(m[1])
    }
  }
  // And the particles the hero models' animations spawn themselves
  // (AE_CL_CREATE_PARTICLE_EFFECT events: Earth Spirit's staff trails, Puck's
  // attack warm-up). The client fires those from the model, and one that
  // doesn't exist draws as red error X's (NOTES.md, "Particles a model's
  // animations spawn").
  const modelsDir = join(content, 'models')
  if (existsSync(modelsDir)) {
    for (const f of files(modelsDir, (n) => n.endsWith('_full.vmdl'))) {
      // Not the cosmetic ones (particles/econ/: taunts, deaths with a set on):
      // the mod never plays those, and they draw whole other heroes (Earth
      // Spirit's TI9 taunt brings Juggernaut, Sven, Zeus and more).
      for (const m of readFileSync(f, 'utf8').matchAll(/resource:"(particles\/[^"]+\.vpcf)"/g)) if (!m[1].startsWith('particles/econ/')) wanted.push(m[1])
    }
  }
}
wanted = [...new Set(wanted.map((p) => p.replace(/\\/g, '/').replace(/_c$/, '')))]

if (wanted.length && !args.includes('--list')) {
  // 1. Export (skips what exists; --force re-exports).
  // Exit code 2 means a referenced file was missing; the rest still exported.
  let raw
  try {
    raw = execFileSync(exporter, ['export', content, ...(args.includes('--force') ? ['--force'] : []), ...wanted], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  } catch (e) {
    raw = String(e.stdout ?? '')
    if (e.status !== 2) console.log(String(e.stderr ?? e.message).split('\n').slice(0, 4).join('\n'))
  }
  const out = raw.split('\n')
  const models = out.filter((l) => l.startsWith('model'))
  if (models.length) console.log(models.join('\n'))
  const missing = out.filter((l) => l.startsWith('MISSING'))
  if (missing.length) console.log(missing.join('\n'))

  // 2a. Models the particles draw: export, convert their materials, compile.
  for (const m of new Set([...particleModels(), ...codeModels])) buildModel(m)
  for (const m of overrideMaterials()) buildOverride(m)

  // 2b. Materials on Dota-only shaders, rewritten for Deadlock's (with their PNGs).
  for (const src of files(join(content, 'materials'), (n) => n.endsWith('.vmat'))) {
    const rel = src.slice(content.length + 1).replace(/\\/g, '/')
    if (rel.includes('/models/')) continue
    fixMaterial(src, rel)
  }

  // 2c. Textures the particles brought (Deadlock lacks them): compile what isn't built.
  //     Textures of heroes the mod builds (materials/models/heroes/<hero>, with
  //     models/heroes/<hero> exported) are left to assets/build.ps1. Another
  //     hero's texture a particle borrows is compiled here: Illusory Orb and
  //     Ice Blast draw Mirana's javelin_color, which no hero build makes, and
  //     it was missing in game (2026-12-01).
  for (const src of files(join(content, 'materials'), (n) => n.endsWith('.vtex'))) {
    const rel = src.slice(content.length + 1)
    const hero = /[\\/]models[\\/]heroes[\\/]([^\\/]+)[\\/]/.exec(rel)?.[1]
    if (hero && existsSync(join(content, 'models', 'heroes', hero))) continue
    if (existsSync(join(game, rel + '_c'))) continue
    try {
      execFileSync(compiler, ['-danger_mode_ignore_schema_mismatches', '-game', join(sdk, 'game', 'citadel'), '-i', src, '-nop4', '-f'], { stdio: 'pipe' })
    } catch {
      console.log(`FAILED ${rel.replace(/\\/g, '/')} (texture)`)
    }
  }

  // 2d. Fix and compile every exported particle that is newer than its compiled file.
  for (const src of files(join(content, 'particles'), (n) => n.endsWith('.vpcf'))) {
    const rel = src.slice(content.length + 1)
    const built = join(game, rel + '_c')
    let text = readFileSync(src, 'utf8')
    // No version at all means 0.
    let fixed = text.replace(/m_nBehaviorVersion = ([0-4])\b/, 'm_nBehaviorVersion = 5')
    if (!/m_nBehaviorVersion/.test(fixed)) fixed = fixed.replace(/(_class = "CParticleSystemDefinition"\r?\n)/, '$1\tm_nBehaviorVersion = 5\n')
    fixed = disableChildren(fixed)
    if (fixed !== text) writeFileSync(src, (text = fixed))
    if (existsSync(built) && statSync(built).mtimeMs >= statSync(src).mtimeMs) continue
    try {
      execFileSync(compiler, ['-danger_mode_ignore_schema_mismatches', '-game', join(sdk, 'game', 'citadel'), '-i', src, '-nop4', '-f'], {
        stdio: 'pipe',
      })
    } catch (e) {
      const log = String(e.stdout ?? '') + String(e.stderr ?? '')
      const why = log.split('\n').find((l) => /ERROR|too old|failed/i.test(l) && !/^\s*-+\s*$/.test(l)) ?? 'compile failed'
      console.log(`FAILED ${rel.replace(/\\/g, '/')}: ${why.trim()}`)
    }
  }
}

/**
 * disableChildren turns off these child effects wherever a particle names
 * them: Tiny's tree trail mud needs a texture neither game has
 * (particle_pebble_1), and draws as error checkers without it.
 */
function disableChildren(text) {
  const disabled = ['particles/units/heroes/hero_tiny/tiny_tree_proj_trail_mud.vpcf']
  for (const child of disabled) {
    const ref = `m_ChildRef = resource:"${child}"`
    const at = text.indexOf(ref)
    if (at < 0) continue
    const close = text.indexOf('}', at)
    if (text.slice(at, close).includes('m_bDisableChild = true')) continue
    const indent = /\n([ \t]*)$/.exec(text.slice(0, at))?.[1] ?? '\t\t\t'
    text = `${text.slice(0, at + ref.length)}\n${indent}m_bDisableChild = true${text.slice(at + ref.length)}`
  }
  return text
}

// 2e. Compiling pulls in dependencies Deadlock already has (materials/default/...).
//     Remove those copies so the mount never shadows Deadlock's. The one
//     deliberate shadow is the root sound manifest scripts/voice.mjs writes
//     (Deadlock's entries plus ours), which is how Dota voice lines load.
const intendedShadows = new Set(['soundevents/soundevents_manifest.vrman_c'])
for (const f of files(game, () => true)) {
  const rel = f.slice(game.length + 1).replaceAll('\\', '/')
  if (deadlockHas(rel) && !intendedShadows.has(rel)) {
    rmSync(f)
    console.log(`removed ${rel} (Deadlock ships it)`)
  }
}

// 3. The list the code reads: every compiled particle under the addon.
const compiled = [...files(join(game, 'particles'), (n) => n.endsWith('.vpcf_c'))]
  .map((p) => p.slice(game.length + 1).replace(/\\/g, '/').replace(/_c$/, ''))
  .sort()
const text = `// Generated by scripts/particles.mjs: the Dota particles compiled into the
// mod's local addon (mounted as citadel/invoker_local). Paths only. Don't edit.
export const compiledParticles: ReadonlySet<string> = new Set([
${compiled.map((p) => `  '${p}',`).join('\n')}
])
`
// Only rewrite when it changed: each write hot-reloads a live session.
if (!existsSync(gen) || readFileSync(gen, 'utf8') !== text) writeFileSync(gen, text)
const notCompiled = wanted.filter((w) => !compiled.includes(w))
console.log(`particles: ${compiled.length} compiled${notCompiled.length ? `; not compiled: ${notCompiled.join(', ')}` : ''}`)
