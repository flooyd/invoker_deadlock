// Clockwerk, played on hero_atlas (movement, gun, hitboxes) with 4 abilities
// on Ability 1-4, and his Dota attack (a punch of his armoured fist) on Fire.
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { batteryAssault } from './spells/battery_assault'
import { hookshot } from './spells/hookshot'
import { powerCogs } from './spells/power_cogs'
import { rocketFlare } from './spells/rocket_flare'

export const rattletrap = simpleHero({
  id: 'rattletrap',
  name: 'Clockwerk',
  baseHero: 'hero_atlas',
  model: 'rattletrap',
  // The catalogue listed the Paraflare set's swing (para_attack_anim); his own two.
  attack: dotaAttack('rattletrap', { anims: ['attack_anim', 'attack_alt_anim'] }),
  spells: [batteryAssault, powerCogs, rocketFlare, hookshot],
  greeting: 'Clockwerk: 1 Battery Assault · 2 Power Cogs · 3 Rocket Flare · 4 Hookshot',
})
