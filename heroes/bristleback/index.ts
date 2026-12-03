// Bristleback, played on hero_atlas (movement, gun, hitboxes) with 4
// abilities on Ability 1-4, and his Dota blows on Fire.
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { simpleHero } from '../simple'
import { viscousNasalGoo } from './spells/viscous_nasal_goo'
import { quillSpray } from './spells/quill_spray'
import { bristlebackPassive } from './spells/bristleback'
import { warpath } from './spells/warpath'

export const bristleback = simpleHero({
  id: 'bristleback',
  name: 'Bristleback',
  baseHero: 'hero_atlas',
  model: 'bristleback',
  spells: [viscousNasalGoo, quillSpray, bristlebackPassive, warpath],
  greeting: 'Bristleback: 1 Viscous Nasal Goo · 2 Quill Spray · 3 Bristleback (passive) · 4 Warpath (passive)',
})
