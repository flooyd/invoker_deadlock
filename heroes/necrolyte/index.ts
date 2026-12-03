// Necrophos, played on hero_gigawatt (movement, gun, hitboxes) with 4 abilities
// on Ability 1-4, and his Dota attack (a death-gas bolt) on Fire.
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { simpleHero } from '../simple'
import { deathPulse } from './spells/death_pulse'
import { ghostShroud } from './spells/ghost_shroud'
import { heartstopperAura } from './spells/heartstopper_aura'
import { reapersScythe } from './spells/reapers_scythe'

export const necrolyte = simpleHero({
  id: 'necrolyte',
  name: 'Necrophos',
  baseHero: 'hero_gigawatt',
  model: 'necrolyte',
  spells: [deathPulse, ghostShroud, heartstopperAura, reapersScythe],
  greeting: 'Necrophos: 1 Death Pulse · 2 Ghost Shroud · 3 Heartstopper (passive) · 4 Reaper\'s Scythe',
})
