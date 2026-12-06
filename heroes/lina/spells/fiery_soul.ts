// Fiery Soul (passive): every spell of Lina's that hits an enemy stokes her
// soul by one stack (seven at most), and each new stack restarts the 16 s
// timer for all of them. Each stack makes her attacks 10% faster; from four
// stacks on she runs faster too.
//
// Dota's top level: +28 attack speed and +2.5% move speed a stack, 7 stacks,
// 16 s. Dota's +196 attack speed at full stacks would nearly triple a
// shooter's fire rate; scaled like Bloodrage (+130 there is 60% here), a stack
// is +10% (+70% at seven). The mod has no fractional move speed for players:
// Deadlock's speed boost (haste) stands in from four stacks on. The look is
// Dota's lina_fiery_soul on her model's hands (CreateOnModel, hitbox set
// "hands"), CP1.x = the stack count (its emit rate), played again when the
// count changes.
import { dotaOnly, playIf, type Played } from '../../../core/dotafx'
import { haste } from '../../../core/status'
import { dotaIcon } from '../../../hud/icons'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const maxStacks = 7
const seconds = 16
const perStack = 0.1
const hasteFrom = 4
const flames = dotaOnly('particles/units/heroes/hero_lina/lina_fiery_soul.vpcf')

interface SoulState {
  stacks: number
  until: number
  nextHaste: number
  shown?: Played
  /** pending is a stack to add at the next frame (a spell's hit has no pawn to hand). */
  pending: number
}

function soulOf(hero: HeroRuntime): SoulState {
  return hero.state<SoulState>('fiery_soul', () => ({ stacks: 0, until: 0, nextHaste: 0, pending: 0 }))
}

/**
 * stoke adds a Fiery Soul stack: Lina's spells call it once per cast that hit
 * an enemy. The stack lands at the next frame, where the flames are redrawn.
 */
export function stoke(hero: HeroRuntime): void {
  soulOf(hero).pending++
}

function douse(hero: HeroRuntime): void {
  const s = soulOf(hero)
  s.shown?.remove()
  s.shown = undefined
  s.pending = 0
  if (s.stacks === 0) return
  s.stacks = 0
  s.until = 0
  hero.setAttackSpeed(1)
  hero.note('fiery_soul', undefined)
}

export const fierySoul: SimpleSpell = {
  id: 'fiery_soul',
  name: 'Fiery Soul',
  short: `Passive: each spell that hits adds a stack (max ${maxStacks}, ${seconds}s): +${perStack * 100}% attack speed each, haste from ${hasteFrom}.`,
  cooldown: 0,
  color: '#ff8a2e',
  icon: dotaIcon('lina_fiery_soul'),
  passive: true,
  cast: () => 'Fiery Soul is passive',
  frame(ctx) {
    const s = soulOf(ctx.hero)
    if (s.pending > 0) {
      s.stacks = Math.min(maxStacks, s.stacks + s.pending)
      s.pending = 0
      s.until = ctx.now + seconds
      ctx.hero.setAttackSpeed(1 + perStack * s.stacks)
      s.shown?.remove()
      const model = ctx.hero.look?.modelEntity ?? ctx.pawn.entity
      s.shown = playIf(flames, ctx.pawn.position, { parent: model, points: { 1: { x: s.stacks, y: 0, z: 0 } } })
    }
    if (s.stacks === 0) return
    if (ctx.now >= s.until) return douse(ctx.hero)
    ctx.hero.note('fiery_soul', `×${s.stacks} ${Math.ceil(s.until - ctx.now)}s`)
    if (s.stacks >= hasteFrom && ctx.now >= s.nextHaste) {
      s.nextHaste = ctx.now + 0.5
      haste(ctx.pawn.entity, 1)
    }
  },
  died(hero) {
    douse(hero)
  },
  dispose(hero) {
    douse(hero)
  },
}
