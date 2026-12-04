// Meepo, played on hero_atlas (movement, hitboxes) with 4 abilities on
// Ability 1-4 and his Dota attack (a shovel swing) on Fire. His three clones
// (Divided We Stand) fight beside him, and Tab swaps him into one of them
// (core/control.ts). Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { earthbind } from './spells/earthbind'
import { poof } from './spells/poof'
import { ransack } from './spells/ransack'
import { dividedWeStand } from './spells/divided_we_stand'

export const meepo = simpleHero({
  id: 'meepo',
  name: 'Meepo',
  baseHero: 'hero_atlas',
  model: 'meepo',
  attack: dotaAttack('meepo', { anims: ['attack_anim', 'attack1_anim'] }),
  spells: [earthbind, poof, ransack, dividedWeStand],
  greeting: 'Meepo: 1 Earthbind · 2 Poof · 3 Ransack (passive) · 4 Divided We Stand · Tab: switch Meepo',
})
