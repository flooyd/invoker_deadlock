// Corrosive Weaponry: a passive. Alchemist's blows coat an enemy in acid, 2
// stacks a hit up to 16 (Unstable Concoction adds a stack per second brewed),
// each slowing it 4% for 4 s.
//
// Dota's top level: 16 stacks, 4 s, 4% slow and 4% base attack damage cut a
// stack. The mod can't lower a unit's attack, so the stacks only slow. The
// look is Dota's alchemist_corrosive_weaponry on the coated unit.
import { now } from '../../../core/clock'
import { dotaFx, Marks } from '../../../core/dotafx'
import { slow } from '../../../core/status'
import { dotaIcon } from '../../../hud/icons'
import type { SimpleSpell } from '../../simple'

const maxStacks = 16
const seconds = 4
const perStack = 0.04
const coated = new Marks(dotaFx('particles/units/heroes/hero_alchemist/alchemist_corrosive_weaponry.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'), 0)
const stacks = new Map<number, { n: number; until: number }>()

/** corrode adds n stacks of acid to a unit at position. */
export function corrode(entity: number, position: { x: number; y: number; z: number }, n: number): void {
  const t = now()
  const prior = stacks.get(entity)
  const count = Math.min(maxStacks, (prior && t < prior.until ? prior.n : 0) + n)
  stacks.set(entity, { n: count, until: t + seconds })
  slow(entity, seconds, 1 - perStack * count)
  coated.mark(entity, position, t + seconds)
}

export const corrosiveWeaponry: SimpleSpell = {
  id: 'corrosive_weaponry',
  name: 'Corrosive Weaponry',
  short: `Passive: hits add 2 acid stacks (up to ${maxStacks}), each a ${perStack * 100}% slow for ${seconds}s.`,
  cooldown: 0,
  passive: true,
  color: '#9acd32',
  icon: dotaIcon('alchemist_corrosive_weaponry'),
  cast() {
    return true
  },
  attackHit(target) {
    corrode(target.entity, target.position, 2)
  },
  frame(ctx) {
    coated.sweep(ctx.now)
  },
}
