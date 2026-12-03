// Quill Spray: Bristleback sprays quills all around him. Every enemy within
// 650 takes 85, plus 30 for each time quills hit it in the last 14 s (500
// at most), so a target that stays near him hurts more with each spray. Goo
// on a target makes the quills hit harder too (its lost armor).
//
// Dota's top level: 700 radius, 3 s cooldown, 85 + 30 a stack, 14 s stacks,
// 500 max. The look is Dota's: bristleback_quill_spray bursts from him and
// bristleback_quill_spray_impact sticks quills in each unit hit (CP1 on its
// body), with QuillSpray.Cast and .Target. His back (Bristleback) lets loose
// the same spray: sprayQuills.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell, SimpleSpellContext } from '../../simple'
import { gooAmp } from './viscous_nasal_goo'
import { warpathStack } from './warpath'

const radius = 650
const base = 85
const perStack = 30
const stackSeconds = 14
const most = 500
const spray = dotaFx('particles/units/heroes/hero_bristleback/bristleback_quill_spray.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const quilled = dotaOnly('particles/units/heroes/hero_bristleback/bristleback_quill_spray_impact.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Bristleback.QuillSpray.Cast', 'Abrams.Melee.Swing'),
  target: dotaSound('Hero_Bristleback.QuillSpray.Target', ''),
}

/** hitsOf is when quills last hit each unit (the stacks). */
function hitsOf(hero: HeroRuntime): Map<number, number[]> {
  return hero.state('quill_spray', () => new Map<number, number[]>())
}

/** sprayQuills is one spray from Bristleback (a cast, or his back letting loose); label names it in /dmg. */
export function sprayQuills(ctx: SimpleSpellContext, label: string): number {
  const at = ctx.pawn.position
  play(spray, at, { seconds: 2 })
  sound(ctx.pawn.entity, SOUND.cast)
  const hits = hitsOf(ctx.hero)
  const targets = inRadius(ctx.team, at, radius)
  for (const t of targets) {
    const before = (hits.get(t.entity) ?? []).filter((when) => when > ctx.now - stackSeconds)
    const amount = Math.min(most, base + perStack * before.length) * gooAmp(ctx.hero, t.entity)
    hurt(ctx.player, t.entity, amount, label)
    hits.set(t.entity, [...before, ctx.now])
    playIf(quilled, t.position, { parent: t.entity, follow: { 1: t.entity }, seconds: 1.5 })
    sound(t.entity, SOUND.target)
  }
  // Forget units that fled the stacks' window.
  for (const [entity, times] of hits) if (!times.some((when) => when > ctx.now - stackSeconds)) hits.delete(entity)
  return targets.length
}

export const quillSpray: SimpleSpell = {
  id: 'quill_spray',
  name: 'Quill Spray',
  short: `${base} dmg in ${radius}u, +${perStack} for each spray that hit it in ${stackSeconds}s (max ${most}).`,
  cooldown: 3,
  color: '#c98a3a',
  icon: dotaIcon('bristleback_quill_spray'),
  anim: 'quill_spray',
  animSeconds: 0.5,
  cast(ctx) {
    sprayQuills(ctx, 'Quill Spray')
    warpathStack(ctx)
    return true
  },
  dispose(hero) {
    hitsOf(hero).clear()
  },
}
