// Writes core/models.gen.ts: every compiled Dota model the mod can use, from
// the .prepared.json files assets/prepare_hero.py leaves in each hero folder.
//
//   node scripts/catalog.mjs        (assets/build.mjs runs it after compiling)
//
// Each entry has the model's resource path, its kind (hero, unit, prop), the
// sequences it can play, and a best guess at its idle, run, attack, death and
// spawn sequences (Dota's activities: ACT_DOTA_IDLE, ACT_DOTA_RUN, ...). Only
// names go in it, no Valve data, so the file is safe to keep in the repo.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { contentAddon } from './platform.mjs'

const addonModels = join(contentAddon, 'models')
/** modelDirs hold one folder per built model set: the heroes, the lane creeps and Roshan (assets/build.mjs otherFolders). */
const modelDirs = [join(addonModels, 'heroes'), join(addonModels, 'creeps', 'lane_creeps'), join(addonModels, 'creeps')]
const out = join(import.meta.dirname, '..', 'core', 'models.gen.ts')

/**
 * variants mark sequences that are alternates of the plain one: moods
 * (injured, haste, aggressive), cosmetic sets (Pudge's hh_/trapper_/ti7,
 * Crystal Maiden's ward_/screeauk/dplus), and showcase poses (loadout, taunt).
 * Each match counts against a name; the plain sequence has none.
 */
const variants = [
  /injured/i, /haste/i, /agg/i, /no_wings/i, /_alt/i, /rare/i, /20\d\d/, /bloom/i, /loadout/i, /portrait/i,
  /versus/i, /taunt/i, /ahpuck/i, /ti\d/i, /divine/i, /_tp\b/i, /teleport/i, /statue/i, /^hh_/i, /trapper/i,
  /dendi|ftp/i, /immortal/i, /harpoon|whalehook/i, /^ward|wardstaff/i, /screeauk/i, /dplus/i, /arcana/i,
  /persona/i, /treasure/i, /debug/i, /overkill/i, /facial/i, /chase/i, /override/i, /_copy/i, /suffer/i,
]
const penalty = (name) => variants.reduce((n, re) => n + Number(re.test(name)), 0)

/** pick finds the plainest sequence for an activity, falling back to a name match. */
function pick(seqs, activity, word, looping) {
  const fits = (s) => looping === undefined || s.looping === looping
  // Fewest variant marks, then visible before hidden (hidden ones still play by name), then shortest.
  const order = (a, b) =>
    penalty(a.name) - penalty(b.name) || Number(Boolean(a.hidden)) - Number(Boolean(b.hidden)) || a.name.length - b.name.length
  const exact = seqs.filter((s) => s.activity === activity && fits(s)).sort(order)
  if (exact.length) return exact[0].name
  const named = seqs.filter((s) => s.name.toLowerCase().includes(word) && fits(s)).sort(order)
  if (named.length) return named[0].name
  return seqs.find((s) => s.activity === activity)?.name
}

/** plainest lists the least-varied sequences for an activity (Dota's attack pairs: attack, attack2). */
function plainest(seqs, activity, most = 2) {
  const fits = seqs.filter((s) => s.activity === activity && !s.looping)
  if (!fits.length) return []
  const best = Math.min(...fits.map((s) => penalty(s.name)))
  return fits
    .filter((s) => penalty(s.name) === best)
    .sort((a, b) => Number(Boolean(a.hidden)) - Number(Boolean(b.hidden)) || a.name.length - b.name.length)
    .slice(0, most)
    .map((s) => s.name)
}

/** castFor finds the cast sequence for ability slot n (1-4, the ultimate also as 5/6 in some heroes). */
function castFor(seqs, n) {
  const names = [`ACT_DOTA_CAST_ABILITY_${n}`, `ACT_DOTA_CHANNEL_ABILITY_${n}`]
  for (const a of names) {
    const found = plainest(seqs, a, 1)
    if (found.length) return found[0]
  }
  return undefined
}

const entries = []
for (const [modelsDir, hero] of modelDirs.flatMap((d) => (existsSync(d) ? readdirSync(d).sort().map((h) => [d, h]) : []))) {
  const file = join(modelsDir, hero, '.prepared.json')
  if (!existsSync(file)) continue
  const manifest = JSON.parse(readFileSync(file, 'utf8'))
  for (const [name, m] of Object.entries(manifest.models)) {
    const seqs = m.sequences
    const key = name.replace(/[^A-Za-z0-9_]/g, '_')
    entries.push({
      key,
      hero,
      kind: m.kind,
      resource: m.resource,
      idle: pick(seqs, 'ACT_DOTA_IDLE', 'idle', true),
      run: pick(seqs, 'ACT_DOTA_RUN', 'run', true),
      attack: pick(seqs, 'ACT_DOTA_ATTACK', 'attack'),
      death: pick(seqs, 'ACT_DOTA_DIE', 'death'),
      spawn: pick(seqs, 'ACT_DOTA_SPAWN', 'spawn'),
      attacks: [...plainest(seqs, 'ACT_DOTA_ATTACK'), ...plainest(seqs, 'ACT_DOTA_ATTACK2', 1)].slice(0, 2),
      casts: [1, 2, 3, 4].map((n) => castFor(seqs, n) ?? null),
      sequences: [...new Set(seqs.map((s) => s.name))],
    })
  }
}

const q = (s) => (s === undefined ? 'undefined' : JSON.stringify(s))
// No built models at all means Modlock Tools is missing or empty (a fresh
// machine), not that every hero went away: keep the catalogue the mod has.
if (entries.length === 0) {
  console.log(`catalog: no prepared models under ${addonModels}; ${out} left as it is`)
  process.exit(0)
}
const body = entries
  .map(
    (e) => `  ${e.key}: {
    hero: ${q(e.hero)},
    kind: ${q(e.kind)},
    resource: ${q(e.resource)},
    idle: ${q(e.idle)},
    run: ${q(e.run)},
    attack: ${q(e.attack)},
    death: ${q(e.death)},
    spawn: ${q(e.spawn)},
    attacks: ${JSON.stringify(e.attacks)},
    casts: ${JSON.stringify(e.casts)},
    sequences: ${JSON.stringify(e.sequences)},
  },`,
  )
  .join('\n')

writeFileSync(
  out,
  `// Generated by scripts/catalog.mjs from the compiled Dota models
// (assets/build.mjs runs it). Don't edit by hand: rebuild the models instead.
//
// dotaModels.<name>.resource is the path to precache and createModel; idle,
// run, attack, death and spawn are best guesses (check them with /anim).

/** DotaModel is one compiled Dota model and the sequences it can play. */
export interface DotaModel {
  /** hero is the folder it was exported into. */
  readonly hero: string
  /** kind: hero (a merged hero), unit (a summon or spirit) or prop. */
  readonly kind: 'hero' | 'unit' | 'prop'
  readonly resource: string
  readonly idle?: string
  readonly run?: string
  readonly attack?: string
  readonly death?: string
  readonly spawn?: string
  /** attacks are its plain attack sequences (Dota alternates two). */
  readonly attacks: readonly string[]
  /** casts are the cast sequences for ability slots 1-4 (null where the model has none). */
  readonly casts: readonly (string | null)[]
  readonly sequences: readonly string[]
}

/** dotaScale draws a Dota model at Deadlock's size: Dota's Invoker is ~250 units tall, Seven ~96. */
export const dotaScale = 0.4

export const dotaModels = {
${body}
} as const satisfies Record<string, DotaModel>

export type DotaModelName = keyof typeof dotaModels
`,
)
console.log(`wrote ${out}: ${entries.map((e) => e.key).join(', ')}`)
