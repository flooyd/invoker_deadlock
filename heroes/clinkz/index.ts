// Clinkz, played on hero_gigawatt (movement, gun, hitboxes) with 4 abilities
// on Ability 1-4, and his Dota attack (a flaming arrow from his bow) on Fire.
// His Skeleton Archers rise as Skeleton Walk ends (archers.ts).
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import type { HeroDefinition } from '../hero'
import { simpleHero } from '../simple'
import { deathPact } from './spells/death_pact'
import { searingArrows } from './spells/searing_arrows'
import { skeletonWalk } from './spells/skeleton_walk'
import { strafe } from './spells/strafe'

const base = simpleHero({
  id: 'clinkz',
  name: 'Clinkz',
  baseHero: 'hero_gigawatt',
  model: 'clinkz',
  attack: dotaAttack('clinkz', { anims: ['attack_anim'] }),
  spells: [strafe, searingArrows, deathPact, skeletonWalk],
  greeting: 'Clinkz: 1 Strafe · 2 Searing Arrows (on/off) · 3 Death Pact · 4 Skeleton Walk',
})

// Searing Arrows' key only turns its autocast on and off: an AI pressing it would turn it off.
export const clinkz: HeroDefinition = base.ai ? { ...base, ai: { ...base.ai, spells: base.ai.spells.filter((s) => s.id !== 'searing_arrows') } } : base
