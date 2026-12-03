// Beastmaster, played on hero_atlas (movement, gun, hitboxes) with 4 abilities
// on Ability 1-4, and his Dota attack (an axe swing) on Fire.
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { wildAxes } from './spells/wild_axes'
import { summonRazorback } from './spells/summon_razorback'
import { summonRaptors } from './spells/summon_raptors'
import { primalRoar } from './spells/primal_roar'

export const beastmaster = simpleHero({
  id: 'beastmaster',
  name: 'Beastmaster',
  baseHero: 'hero_atlas',
  model: 'beastmaster',
  attack: dotaAttack('beastmaster', { anims: ['attack_anim', 'attack2_anim'] }),
  spells: [wildAxes, summonRazorback, summonRaptors, primalRoar],
  greeting: 'Beastmaster: 1 Wild Axes · 2 Summon Razorback · 3 Summon Raptors · 4 Primal Roar',
})
