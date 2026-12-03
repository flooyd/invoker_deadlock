// Ancient Apparition on hero_gigawatt (Seven: movement, hitboxes), with his
// Dota ice bolts on fire. Cold Feet, Ice Vortex, Chilling Touch (autocast,
// the key toggles it) and Ice Blast (press again to release) on Ability 1-4,
// as in Dota's order.
import { simpleHero } from '../simple'
import { chillingTouch } from './spells/chilling_touch'
import { coldFeet } from './spells/cold_feet'
import { iceBlast } from './spells/ice_blast'
import { iceVortex } from './spells/ice_vortex'

export const ancientApparition = simpleHero({
  id: 'ancient_apparition',
  name: 'Ancient Apparition',
  baseHero: 'hero_gigawatt',
  model: 'ancient_apparition',
  spells: [coldFeet, iceVortex, chillingTouch, iceBlast],
  // Sounds borrowed from Kelvin (ice) and Lady Geist (the curse).
  precacheHeroes: ['hero_gigawatt', 'hero_kelvin', 'hero_ghost'],
})
