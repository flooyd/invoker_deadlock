// Juggernaut on hero_atlas (Abrams, a melee brawler: movement, hitboxes),
// with his Dota sword swings on fire. Blade Fury, Healing Ward, Blade Dance
// (passive) and Omnislash on Ability 1-4, as in Dota's order.
import { simpleHero } from '../simple'
import { bladeDanceSpell } from './spells/blade_dance'
import { bladeFury } from './spells/blade_fury'
import { healingWard } from './spells/healing_ward'
import { omnislash } from './spells/omnislash'

export const juggernaut = simpleHero({
  id: 'juggernaut',
  name: 'Juggernaut',
  baseHero: 'hero_atlas',
  model: 'juggernaut',
  spells: [bladeFury, healingWard, bladeDanceSpell, omnislash],
  // Sounds borrowed from Mo & Krill (the spin) and Shiv (slashes).
  precacheHeroes: ['hero_atlas', 'hero_krill', 'hero_shiv'],
})
