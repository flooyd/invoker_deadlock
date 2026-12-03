// Abaddon, played on hero_atlas (movement, gun, hitboxes) with 4 abilities
// on Ability 1-4, and his Dota attack (a mace swing) on Fire.
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { mistCoil } from './spells/mist_coil'
import { aphoticShield } from './spells/aphotic_shield'
import { curseOfAvernus } from './spells/curse_of_avernus'
import { borrowedTime } from './spells/borrowed_time'

export const abaddon = simpleHero({
  id: 'abaddon',
  name: 'Abaddon',
  baseHero: 'hero_atlas',
  model: 'abaddon',
  attack: dotaAttack('abaddon', { anims: ['mace_attack1_anim', 'mace_attack2_anim'] }),
  spells: [mistCoil, aphoticShield, curseOfAvernus, borrowedTime],
  greeting: 'Abaddon: 1 Mist Coil · 2 Aphotic Shield · 3 Curse of Avernus · 4 Borrowed Time',
})
