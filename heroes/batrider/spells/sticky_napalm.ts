// Sticky Napalm: Batrider drenches a circle at the crosshair in sticky oil.
// Each enemy in it takes 28 and gains a stack (up to 10, 7 s): each stack
// slows it 8% and adds 24 to every blow and spell of Batrider's that hits it.
//
// Dota's top level: 600 range, 375 radius, 7 s, 10 stacks, 24 a stack, 8%
// slow a stack, 28 on application, 4 s cooldown (2 here: a shooter's pace
// suits spamming it as Dota players do). The look is Dota's
// batrider_stickynapalm_impact where it lands (CP1.x the radius, CP3 the
// point), batrider_stickynapalm_debuff and _stack (CP1.x the count) on the
// oiled, with StickyNapalm.Cast and .Impact.
import { now } from '../../../core/clock'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, Marks, play, playIf, type Played } from '../../../core/dotafx'
import { sound, soundAtPoint } from '../../../core/effects'
import { slow } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { groundPoint } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const range = 600
const radius = 375
const seconds = 7
const maxStacks = 10
const perStack = 24
const slowPerStack = 0.08
const onHit = 28
const splash = dotaFx('particles/units/heroes/hero_batrider/batrider_stickynapalm_impact.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const oiled = new Marks(dotaOnly('particles/units/heroes/hero_batrider/batrider_stickynapalm_debuff.vpcf'), 0)
const counter = dotaOnly('particles/units/heroes/hero_batrider/batrider_stickynapalm_stack.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Batrider.StickyNapalm.Cast', 'Abrams.Melee.Swing'),
  impact: dotaSound('Hero_Batrider.StickyNapalm.Impact', ''),
}

const stacks = new Map<number, { n: number; until: number; shown?: Played }>()

/** napalmBonus is the extra damage Batrider's next hit on entity carries. */
export function napalmBonus(entity: number): number {
  const s = stacks.get(entity)
  return s && now() < s.until ? s.n * perStack : 0
}

export const stickyNapalm: SimpleSpell = {
  id: 'sticky_napalm',
  name: 'Sticky Napalm',
  short: `Oil a ${radius}u circle: ${onHit} damage, a stack (up to ${maxStacks}) for ${seconds}s: ${slowPerStack * 100}% slow and +${perStack} to your hits a stack.`,
  cooldown: 2,
  color: '#d2691e',
  icon: dotaIcon('batrider_sticky_napalm'),
  anim: 'napalm_anim',
  animSeconds: 0.3,
  cast(ctx) {
    const at = groundPoint(ctx, range)
    play(splash, at, { points: { 1: { x: radius, y: radius, z: radius }, 3: at }, seconds: 2 })
    sound(ctx.pawn.entity, SOUND.cast)
    soundAtPoint(at, SOUND.impact, 2)
    const until = ctx.now + seconds
    for (const t of inRadius(ctx.team, at, radius)) {
      const prior = stacks.get(t.entity)
      const n = Math.min(maxStacks, (prior && ctx.now < prior.until ? prior.n : 0) + 1)
      prior?.shown?.remove()
      const shown = playIf(counter, t.position, { parent: t.entity, points: { 1: { x: n, y: 0, z: 0 } }, seconds })
      stacks.set(t.entity, { n, until, shown })
      oiled.mark(t.entity, t.position, until)
      slow(t.entity, seconds, Math.max(0.2, 1 - slowPerStack * n))
      hurt(ctx.player, t.entity, onHit, 'Sticky Napalm')
    }
    return true
  },
  modifyAttack(amount, target) {
    return amount + napalmBonus(target.entity)
  },
  frame(ctx) {
    oiled.sweep(ctx.now)
  },
}
