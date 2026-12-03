// Axe, played on hero_atlas (movement, gun, hitboxes) with 4 abilities on
// Ability 1-4, and his Dota attack (an axe swing) on Fire.
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { berserkersCall } from './spells/berserkers_call'
import { battleHunger } from './spells/battle_hunger'
import { counterHelix } from './spells/counter_helix'
import { cullingBlade } from './spells/culling_blade'

export const axe = simpleHero({
  id: 'axe',
  name: 'Axe',
  baseHero: 'hero_atlas',
  model: 'axe',
  // The catalogue lists only his main swing; he alternates it with the backhand.
  attack: dotaAttack('axe', { anims: ['attack_main_anim', 'attack_alt_anim'] }),
  spells: [berserkersCall, battleHunger, counterHelix, cullingBlade],
  greeting: "Axe: 1 Berserker's Call · 2 Battle Hunger · 3 Counter Helix · 4 Culling Blade",
})
