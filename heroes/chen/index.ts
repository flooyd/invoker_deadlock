// Chen, played on hero_gigawatt (movement, gun, hitboxes) with 4 abilities
// on Ability 1-4, and his Dota attack (a holy bolt) on Fire.
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { penitence } from './spells/penitence'
import { holyPersuasion } from './spells/holy_persuasion'
import { divineFavor } from './spells/divine_favor'
import { handOfGod } from './spells/hand_of_god'

export const chen = simpleHero({
  id: 'chen',
  name: 'Chen',
  baseHero: 'hero_gigawatt',
  model: 'chen',
  attack: dotaAttack('chen', { anims: ['attack_anim', 'attack_alt1_anim'] }),
  spells: [penitence, holyPersuasion, divineFavor, handOfGod],
  greeting: 'Chen: 1 Penitence · 2 Holy Persuasion · 3 Divine Favor · 4 Hand of God',
})
