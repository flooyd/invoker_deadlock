// Bane, played on hero_gigawatt (movement, gun, hitboxes) with 4 abilities
// on Ability 1-4, and his Dota attack (a thrown nightmare) on Fire.
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { enfeeble } from './spells/enfeeble'
import { brainSap } from './spells/brain_sap'
import { nightmare } from './spells/nightmare'
import { fiendsGrip } from './spells/fiends_grip'

export const bane = simpleHero({
  id: 'bane',
  name: 'Bane',
  baseHero: 'hero_gigawatt',
  model: 'bane',
  attack: dotaAttack('bane', { anims: ['attack1_anim', 'attack_alt'] }),
  spells: [enfeeble, brainSap, nightmare, fiendsGrip],
  greeting: "Bane: 1 Enfeeble · 2 Brain Sap · 3 Nightmare · 4 Fiend's Grip",
})
