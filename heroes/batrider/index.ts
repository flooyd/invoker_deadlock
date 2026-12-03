// Batrider, played on hero_gigawatt (movement, gun, hitboxes) with 4 abilities
// on Ability 1-4, and his Dota attack (a flung firebolt) on Fire.
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { stickyNapalm } from './spells/sticky_napalm'
import { flamebreak } from './spells/flamebreak'
import { firefly } from './spells/firefly'
import { flamingLasso } from './spells/flaming_lasso'

export const batrider = simpleHero({
  id: 'batrider',
  name: 'Batrider',
  baseHero: 'hero_gigawatt',
  model: 'batrider',
  attack: dotaAttack('batrider', { anims: ['attack'] }),
  spells: [stickyNapalm, flamebreak, firefly, flamingLasso],
  greeting: 'Batrider: 1 Sticky Napalm · 2 Flamebreak · 3 Firefly · 4 Flaming Lasso',
})
