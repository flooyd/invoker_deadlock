// Pudge on hero_atlas (Abrams: a brawler's movement and hitboxes): Meat Hook,
// Rot (toggle), Meat Shield and Dismember (channel) on Ability 1-4, and his
// Dota melee attack (cleaver swings that play his attack animation) on fire.
import { simpleHero } from '../simple'
import { dismember } from './spells/dismember'
import { meatHook } from './spells/meat_hook'
import { meatShield } from './spells/meat_shield'
import { rot } from './spells/rot'

export const pudge = simpleHero({
  id: 'pudge',
  name: 'Pudge',
  baseHero: 'hero_atlas',
  model: 'pudge',
  spells: [meatHook, rot, meatShield, dismember],
  precacheHeroes: ['hero_atlas', 'hero_bebop', 'hero_bookworm', 'hero_viper', 'hero_kelvin', 'hero_inferno', 'hero_synth'],
})
