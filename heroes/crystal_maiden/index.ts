// Crystal Maiden on hero_gigawatt (movement, hitboxes): Crystal Nova,
// Frostbite, Arcane Aura (passive) and Freezing Field (channel) on Ability
// 1-4, and her Dota attack (a homing shard of frost) on the fire button.
import { simpleHero } from '../simple'
import { arcaneAura } from './spells/arcane_aura'
import { crystalNova } from './spells/crystal_nova'
import { freezingField } from './spells/freezing_field'
import { frostbite } from './spells/frostbite'

export const crystalMaiden = simpleHero({
  id: 'crystal_maiden',
  name: 'Crystal Maiden',
  baseHero: 'hero_gigawatt',
  model: 'crystal_maiden',
  spells: [crystalNova, frostbite, arcaneAura, freezingField],
  precacheHeroes: ['hero_gigawatt', 'hero_kelvin'],
})
