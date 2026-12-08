// Scaffolds a playable hero: heroes/<id>/index.ts (a simpleHero) and one file
// per spell in heroes/<id>/spells/, registered in heroes/index.ts.
//
//   node scripts/new-hero.mjs <dota model folder> --from-dota        the hero's real kit, from Dota's data
//   node scripts/new-hero.mjs <id> "<Name>" --spells "A,B,C,D"       by hand
//   options: --base hero_gigawatt (the Deadlock hero underneath), --dota <prefix> (Dota's name, when the id differs)
//
// --from-dota reads Dota's public hero data (dota2.com/datafeed): the three
// basic abilities and the ultimate (no innates, no Aghanim's or Shard-only
// ones), with their names, icons, cooldowns, cast ranges, radius and damage.
// Each spell starts as a PLACEHOLDER that hits an area with those numbers;
// its file carries Dota's description and values as the spec to build it
// from (add-spell skill). assets/build.mjs runs this for every newly built
// hero model. Refuses to touch an existing hero folder.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args.splice(i, 2)[1] : fallback
}
const has = (name) => {
  const i = args.indexOf(`--${name}`)
  if (i >= 0) args.splice(i, 1)
  return i >= 0
}
// The Deadlock hero underneath: Seven for casters, Abrams for Dota's melee heroes.
let base = flag('base', undefined)
const dotaFlag = flag('dota', undefined)
const spellsFlag = flag('spells', undefined)
const fromDota = has('from-dota')
let [id, name] = args
if (!id || !/^[a-z][a-z0-9_]*$/.test(id) || (!name && !fromDota)) {
  console.error('usage: node scripts/new-hero.mjs <id> --from-dota | <id> "<Name>" --spells "A,B,C,D"  [--base hero_x] [--dota <prefix>]')
  process.exit(1)
}

const dir = join(root, 'heroes', id)
if (existsSync(dir)) {
  console.log(`heroes/${id} exists; not touching it`)
  process.exit(0)
}
// A hero already drawn with this model under another id (Tiny is heroes/tiny
// on tiny_04): nothing to scaffold.
for (const h of readdirSync(join(root, 'heroes'), { withFileTypes: true })) {
  const index = join(root, 'heroes', h.name, 'index.ts')
  if (h.isDirectory() && existsSync(index) && readFileSync(index, 'utf8').includes(`model: '${id}'`)) {
    console.log(`heroes/${h.name} already plays model ${id}; not scaffolding`)
    process.exit(0)
  }
}

const catalogue = readFileSync(join(root, 'core', 'models.gen.ts'), 'utf8')
// The hero's model is the catalogue entry named after it, or else the hero
// model built from its folder under another name (Marci's is marci_base).
const modelKey = new RegExp(`^  ${id}: \\{`, 'm').test(catalogue)
  ? id
  : catalogue.match(new RegExp(`^  (\\w+): \\{\\n    hero: "${id}",\\n    kind: "hero"`, 'm'))?.[1]
const hasModel = modelKey !== undefined

/** Dota model folders whose hero has another internal name (npc_dota_hero_<name>). */
const npcOf = {
  zeus: 'zuus', shadow_fiend: 'nevermore', wraith_king: 'skeleton_king', treant_protector: 'treant',
  lanaya: 'templar_assassin', siren: 'naga_siren', rikimaru: 'riki', drow: 'drow_ranger', gyro: 'gyrocopter',
  tiny_01: 'tiny', witchdoctor: 'witch_doctor', shadowshaman: 'shadow_shaman', winterwyvern: 'winter_wyvern',
  nerubian_assassin: 'nyx_assassin', blood_seeker: 'bloodseeker', vengeful: 'vengefulspirit', doom: 'doom_bringer',
  nightstalker: 'night_stalker', tuskarr: 'tusk', antimage_female: 'antimage',
}

const camel = (s) => s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+(.)/g, (_, c) => c.toUpperCase()).replace(/[^a-zA-Z0-9]/g, '')
const snake = (s) => s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const quote = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
const colors = ['#7fd3ff', '#c78bff', '#9dff8a', '#ffb02e']
const feed = async (path) => {
  const res = await fetch(`https://www.dota2.com/datafeed/${path}`, { signal: AbortSignal.timeout(15000) })
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
  return (await res.json()).result.data
}

/** A spell: name, id, icon, numbers, and the Dota spec for its file's header. */
let spells
if (fromDota) {
  const heroes = (await feed('herolist?language=english')).heroes
  const want = `npc_dota_hero_${dotaFlag ?? npcOf[id] ?? id}`
  const hero = heroes.find((h) => h.name === want) ?? heroes.find((h) => norm(h.name_loc) === norm(id))
  if (!hero) {
    console.error(`no Dota hero ${want}; pass --dota <name> (the part after npc_dota_hero_)`)
    process.exit(1)
  }
  const data = (await feed(`herodata?language=english&hero_id=${hero.id}`)).heroes[0]
  name ??= data.name_loc
  base ??= data.attack_capability === 1 ? 'hero_atlas' : 'hero_gigawatt'
  const usable = data.abilities.filter(
    (a) => !a.ability_is_innate && !a.ability_is_granted_by_scepter && !a.ability_is_granted_by_shard && a.name_loc,
  )
  const picked = [...usable.filter((a) => a.type === 0).slice(0, 3), ...usable.filter((a) => a.type === 1).slice(0, 1)]
  const last = (xs) => (xs && xs.length ? xs[xs.length - 1] : undefined)
  spells = picked.map((a, i) => {
    const sv = a.special_values ?? []
    const value = (test) => last(sv.find((v) => test(v.name) && !v.is_percentage)?.values_float)
    const shown = sv.filter((v) => v.heading_loc)
    // %name% in the description is a value; %% is a percent sign.
    const desc = (a.desc_loc ?? '')
      .replace(/%([a-z_]+)%/gi, (_, k) => sv.find((v) => v.name === k)?.values_float?.join('/') ?? k)
      .replace(/%%/g, '%')
      .replace(/<[^>]+>/g, '')
    return {
      name: a.name_loc,
      id: snake(a.name_loc),
      ident: camel(a.name_loc),
      color: colors[i],
      ult: a.type === 1,
      icon: a.name,
      cooldown: last(a.cooldowns) || (a.type === 1 ? 60 : 10),
      range: last(a.cast_ranges) ?? 0,
      radius: value((n) => /radius|area/i.test(n)) ?? (a.type === 1 ? 300 : 200),
      damage: value((n) => /damage/i.test(n) && !/pct|interval|tick|bonus/i.test(n)) ?? (a.type === 1 ? 250 : 120),
      spec: [
        `Dota: ${a.name} (${a.type === 1 ? 'ultimate' : 'basic'}${(BigInt(a.behavior ?? 0) & 2n) !== 0n ? ', PASSIVE in Dota: make it a buff or aura, not a cast' : ''}). Cooldown ${(a.cooldowns ?? []).join('/')}s, cast range ${(a.cast_ranges ?? []).join('/')}.`,
        ...wrap(desc),
        ...shown.map((v) => `  ${v.heading_loc.replace(/:$/, '')}: ${(v.values_float ?? []).join('/')}${v.is_percentage ? '%' : ''}`),
      ],
    }
  })
} else {
  const names = (spellsFlag ?? 'Ability One,Ability Two,Ability Three,Ultimate').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 4)
  spells = names.map((n, i) => ({
    name: n, id: snake(n), ident: camel(n), color: colors[i], ult: i === 3,
    cooldown: i === 3 ? 60 : 10, range: 1500, radius: i === 3 ? 300 : 200, damage: i === 3 ? 250 : 120, spec: [],
  }))
  // Icons by name from Dota's ability list (Nature's Call -> furion_force_of_nature).
  try {
    const list = (await feed('abilitylist?language=english')).itemabilities
    const prefix = dotaFlag ?? npcOf[id] ?? id
    for (const s of spells) {
      const hits = list.filter((a) => a.name_loc && norm(a.name_loc) === norm(s.name)).map((a) => a.name)
      s.icon = hits.find((h) => h.startsWith(`${prefix}_`)) ?? hits[0]
    }
  } catch (e) {
    console.warn(`no icons: could not read Dota's ability list (${e.message})`)
  }
}

function wrap(text, width = 76) {
  const out = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && line.length + word.length + 1 > width) {
      out.push(line)
      line = word
    } else line = line ? `${line} ${word}` : word
  }
  if (line) out.push(line)
  return out
}

base ??= 'hero_gigawatt'
mkdirSync(join(dir, 'spells'), { recursive: true })
for (const s of spells) {
  const self = s.range === 0
  writeFileSync(
    join(dir, 'spells', `${s.id}.ts`),
    `// ${s.name}: PLACEHOLDER. Hits an area ${self ? 'around the hero' : 'at the crosshair'}; replace with the real ability.
${s.spec.map((l) => `// ${l}`.trimEnd()).join('\n')}${s.spec.length ? '\n//\n' : ''}// Make it work like Dota: the port-dota-ability, hero-runtime and
// dota-particles skills; worked examples in heroes/furion, puck, brewmaster,
// pudge and crystal_maiden. Building blocks: heroes/common.ts (pickTarget,
// groundPoint), core/targeting.ts, core/status.ts (stun, slow, root, silence,
// push), core/dotafx.ts (dotaFx, play), heroes/spell.ts (hurt feeds /dmg).
import { groundAt } from '../../../core/aim'
import { declare, fx, sized } from '../../../core/effects'
import { inRadius } from '../../../core/targeting'
${s.icon ? "import { dotaIcon } from '../../../hud/icons'\n" : ''}import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

${self ? '' : `const range = ${s.range || 1500}\n`}const radius = ${s.radius}
const damage = ${s.damage}
const blast = declare('particles/abilities/inferno/inferno_afterburn_explode.vpcf')

export const ${s.ident}: SimpleSpell = {
  id: ${quote(s.id)},
  name: ${quote(s.name)},
  short: \`Placeholder: \${damage} dmg in \${radius}u ${self ? 'around you' : 'at the crosshair'}.\`,
  cooldown: ${s.cooldown},
  color: '${s.color}',
${s.icon ? `  icon: dotaIcon(${quote(s.icon)}),` : `  // icon: dotaIcon('<dota ability name>'),`}
  // anim: '<sequence>', animSeconds: 0.6,   (see dotaModels.${hasModel ? modelKey : '<model>'}.sequences)
  cast(ctx) {
    const point = ${self ? 'ctx.pawn.position' : 'groundAt(ctx.aim(range).point)'}
    fx(blast, point, 2, sized(radius))
    for (const t of inRadius(ctx.team, point, radius)) hurt(ctx.player, t.entity, damage, ${quote(s.name)})
    return true
  },
}
`,
  )
}

writeFileSync(
  join(dir, 'index.ts'),
  `// ${name}, played on ${base} (movement, gun, hitboxes) with ${spells.length} abilities
// on Ability 1-${spells.length}. Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { simpleHero } from '../simple'
${spells.map((s) => `import { ${s.ident} } from './spells/${s.id}'`).join('\n')}

export const ${camel(id)} = simpleHero({
  id: '${id}',
  name: ${quote(name)},
  baseHero: '${base}',
${hasModel ? `  model: '${modelKey}',\n` : `  // model: '${id}',   (after node assets/build.mjs ${id} puts it in core/models.gen.ts)\n`}  spells: [${spells.map((s) => s.ident).join(', ')}],
})
`,
)

// Register it last, so a hot reload never sees a half-written hero.
const indexFile = join(root, 'heroes', 'index.ts')
let index = readFileSync(indexFile, 'utf8')
const importLine = `import { ${camel(id)} } from './${id}'`
// After the last hero import, keeping the file's line endings (CRLF or LF).
index = index.replace(/((?:import \{ \w+ \} from '\.\/\w+'(\r?\n))+)/, (all, _, eol) => `${all}${importLine}${eol}`)
index = index.replace(/export const heroes: readonly HeroDefinition\[\] = \[([^\]]*)\]/, (_, list) => `export const heroes: readonly HeroDefinition[] = [${list}, ${camel(id)}]`)
if (!index.includes(importLine)) {
  console.error('could not register in heroes/index.ts; add it by hand')
  process.exit(1)
}
writeFileSync(indexFile, index)
// Compile the new spells' icons into the mod (scripts/icons.mjs).
try {
  execFileSync(process.execPath, [join(root, 'scripts', 'icons.mjs')], { stdio: 'inherit' })
} catch {
  console.warn('icons: scripts/icons.mjs failed; run it again later')
}
console.log(`made heroes/${id}/ ${name}: ${spells.map((s) => s.name + (s.icon ? '' : ' [no icon]')).join(', ')}${hasModel ? '' : ' (no model yet)'}; /hero ${id} plays it`)
