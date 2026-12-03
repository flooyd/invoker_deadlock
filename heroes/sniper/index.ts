// Sniper on hero_hornet (Vindicta, Deadlock's own sniper: movement, hitboxes):
// Shrapnel (3 charges), Headshot (passive), Take Aim and Assassinate on
// Ability 1-4, and his Dota attack (a rifle shot from the barrel) on fire.
import { simpleHero } from '../simple'
import { assassinate } from './spells/assassinate'
import { headshot } from './spells/headshot'
import { shrapnel } from './spells/shrapnel'
import { takeAim } from './spells/take_aim'

export const sniper = simpleHero({
  id: 'sniper',
  name: 'Sniper',
  baseHero: 'hero_hornet',
  model: 'sniper',
  spells: [shrapnel, headshot, takeAim, assassinate],
  precacheHeroes: ['hero_hornet', 'hero_priest', 'hero_inferno', 'hero_synth'],
})
