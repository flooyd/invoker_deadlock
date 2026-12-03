// Earth Spirit on hero_atlas (Abrams, a melee brawler: movement, hitboxes),
// with his Dota staff attacks on fire. Boulder Smash, Rolling Boulder,
// Geomagnetic Grip and Magnetize are on Ability 1-4, and Stone Remnant, which
// the other four use (heroes/earth_spirit/remnants.ts), on Item 4 (V).
import { simpleHero } from '../simple'
import { boulderSmash } from './spells/boulder_smash'
import { geomagneticGrip } from './spells/geomagnetic_grip'
import { magnetize } from './spells/magnetize'
import { rollingBoulder } from './spells/rolling_boulder'
import { stoneRemnant } from './spells/stone_remnant'

export const earthSpirit = simpleHero({
  id: 'earth_spirit',
  name: 'Earth Spirit',
  baseHero: 'hero_atlas',
  model: 'earth_spirit',
  spells: [boulderSmash, rollingBoulder, geomagneticGrip, magnetize, stoneRemnant],
  // Sounds borrowed from Ivy (stone), Lash (grapple) and Seven (static).
  precacheHeroes: ['hero_atlas', 'hero_tengu', 'hero_lash', 'hero_gigawatt'],
})
