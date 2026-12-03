// Alchemist, played on hero_atlas (movement, gun, hitboxes) with 4 abilities
// on Ability 1-4, and his Dota attack (the ogre's swing) on Fire.
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { acidSpray } from './spells/acid_spray'
import { unstableConcoction } from './spells/unstable_concoction'
import { corrosiveWeaponry } from './spells/corrosive_weaponry'
import { chemicalRage } from './spells/chemical_rage'

export const alchemist = simpleHero({
  id: 'alchemist',
  name: 'Alchemist',
  baseHero: 'hero_atlas',
  model: 'alchemist',
  attack: dotaAttack('alchemist', { anims: ['attack1_anim', 'attack2_anim'] }),
  spells: [acidSpray, unstableConcoction, corrosiveWeaponry, chemicalRage],
  greeting: 'Alchemist: 1 Acid Spray · 2 Unstable Concoction · 3 Corrosive Weaponry · 4 Chemical Rage',
})
