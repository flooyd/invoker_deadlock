// Nature's Prophet on hero_gigawatt (movement, hitboxes): Sprout, Teleportation,
// Nature's Call and Wrath of Nature on Ability 1-4, and his Dota attack (a
// homing bolt of nature from his staff) on the fire button.
import { simpleHero } from '../simple'
import { natureSCall } from './spells/nature_s_call'
import { sprout } from './spells/sprout'
import { teleportation } from './spells/teleportation'
import { wrathOfNature } from './spells/wrath_of_nature'

export const furion = simpleHero({
  id: 'furion',
  name: "Nature's Prophet",
  baseHero: 'hero_gigawatt',
  model: 'furion',
  spells: [sprout, teleportation, natureSCall, wrathOfNature],
  precacheHeroes: ['hero_gigawatt', 'hero_bookworm', 'hero_drifter', 'hero_inferno', 'hero_haze', 'hero_synth'],
})
