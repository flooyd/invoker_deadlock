// Witch Doctor, played on hero_gigawatt (movement, gun, hitboxes) with 4
// abilities on Ability 1-4, and his Dota attack (a thrown bolt) on Fire.
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { paralyzingCask } from './spells/paralyzing_cask'
import { voodooRestoration } from './spells/voodoo_restoration'
import { maledict } from './spells/maledict'
import { deathWard } from './spells/death_ward'

export const witchdoctor = simpleHero({
  id: 'witchdoctor',
  name: 'Witch Doctor',
  baseHero: 'hero_gigawatt',
  model: 'witchdoctor',
  // The catalogue's second attack is a cosmetic set's (bonkers_); his own throw both ways.
  attack: dotaAttack('witchdoctor', { anims: ['witchdoctor_attack_anim', 'witchdoctor_attack_alt_anim'] }),
  spells: [paralyzingCask, voodooRestoration, maledict, deathWard],
  greeting: 'Witch Doctor: 1 Paralyzing Cask · 2 Voodoo Restoration · 3 Maledict · 4 Death Ward',
})
