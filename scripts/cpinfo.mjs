// Shows which control points an imported Dota particle (and its children)
// reads, so the code can set them: position (CP0), a target or end (CP1),
// a radius in some point's x, a duration, a beam's ends.
//
//   node scripts/cpinfo.mjs particles/units/heroes/hero_crystalmaiden/maiden_crystal_nova.vpcf
//
// Reads the exported source under ~/modlock-tools/content/citadel_addons/invoker/
// (scripts/particles.mjs exports it). Lines read "cpN <- Class.field" per file;
// "radius?" marks a control point component feeding a radius-like field.
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const content = join(process.env.MODLOCK_TOOLS_DIR || join(homedir(), 'modlock-tools'), 'content', 'citadel_addons', 'invoker')
const seen = new Set()

function blockAt(text, start) {
  // The innermost { ... } holding index start.
  let depth = 0
  for (let i = start; i >= 0; i--) {
    if (text[i] === '}') depth++
    else if (text[i] === '{') {
      if (depth === 0) return i
      depth--
    }
  }
  return 0
}

function show(path, indent = '') {
  if (seen.has(path)) return
  seen.add(path)
  const file = join(content, path)
  if (!existsSync(file)) {
    console.log(`${indent}${path}: not exported (Deadlock's own, or run scripts/particles.mjs)`)
    return
  }
  const text = readFileSync(file, 'utf8')
  const lines = new Map()
  const note = (cp, what) => {
    if (!lines.has(cp)) lines.set(cp, new Set())
    lines.get(cp).add(what)
  }
  for (const m of text.matchAll(/(m_n\w*(?:CP|ControlPoint)\w*) = (-?\d+)/g)) {
    const cp = Number(m[2])
    if (cp < 0) continue
    const open = blockAt(text, m.index)
    const cls = text.slice(open, m.index).match(/_class = "(\w+)"/)?.[1] ?? '?'
    // A control point component feeding a value: which field is it inside?
    const owner = text.slice(0, open).match(/(m_\w+) = \s*$/)?.[1]
    const radius = owner && /radius|scale|length|distance|width/i.test(owner) ? ' radius?' : ''
    note(cp, `${cls}.${m[1]}${owner && cls === '?' ? ` in ${owner}` : ''}${radius}`)
  }
  for (const m of text.matchAll(/m_nControlPoint = (\d+)\s*\n\s*m_nVectorComponent = (\d+)/g)) {
    const open = blockAt(text, m.index)
    const owner = text.slice(0, open).match(/(m_\w+) = \s*$/)?.[1] ?? '?'
    note(Number(m[1]), `component ${'xyz'[Number(m[2])] ?? m[2]} -> ${owner}`)
  }
  console.log(`${indent}${path}`)
  for (const cp of [...lines.keys()].sort((a, b) => a - b)) console.log(`${indent}  cp${cp} <- ${[...lines.get(cp)].join(', ')}`)
  for (const m of text.matchAll(/m_ChildRef = resource:"([^"]+)"/g)) show(m[1], indent + '  ')
}

for (const p of process.argv.slice(2)) show(p.replace(/_c$/, ''))
