// Puck on hero_gigawatt (movement, hitboxes): Illusory Orb (press again to
// jaunt), Waning Rift, Phase Shift and Dream Coil on Ability 1-4, and Puck's
// Dota attack (a homing bolt of fairy magic) on the fire button.
import { simpleHero } from '../simple'
import { dreamCoil } from './spells/dream_coil'
import { illusoryOrb } from './spells/illusory_orb'
import { phaseShift } from './spells/phase_shift'
import { waningRift } from './spells/waning_rift'

export const puck = simpleHero({
  id: 'puck',
  name: 'Puck',
  baseHero: 'hero_gigawatt',
  model: 'puck',
  spells: [illusoryOrb, waningRift, phaseShift, dreamCoil],
  precacheHeroes: ['hero_gigawatt', 'hero_vampirebat', 'hero_haze', 'hero_ghost', 'hero_unicorn', 'hero_kelvin'],
})
