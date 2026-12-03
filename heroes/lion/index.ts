// Lion, played on hero_gigawatt (movement, gun, hitboxes) with 4 abilities on
// Ability 1-4, and his Dota attack (a demonic bolt) on Fire.
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { earthSpike } from './spells/earth_spike'
import { hex } from './spells/hex'
import { manaDrain } from './spells/mana_drain'
import { fingerOfDeath } from './spells/finger_of_death'

export const lion = simpleHero({
  id: 'lion',
  name: 'Lion',
  baseHero: 'hero_gigawatt',
  model: 'lion',
  // The catalogue's attacks are a cosmetic set's (md_attack); his own swing his staff and backhand.
  attack: dotaAttack('lion', { anims: ['attack_anim', 'attack_backhand_anim'] }),
  spells: [earthSpike, hex, manaDrain, fingerOfDeath],
  greeting: 'Lion: 1 Earth Spike · 2 Hex · 3 Mana Drain · 4 Finger of Death',
})
