// Lina, played on hero_gigawatt (movement, hitboxes) with Dragon Slave, Light
// Strike Array, Fiery Soul (passive) and Laguna Blade on Ability 1-4, and her
// Dota attack (a fireball from her hand) on Fire.
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { dragonSlave } from './spells/dragon_slave'
import { lightStrikeArray } from './spells/light_strike_array'
import { fierySoul } from './spells/fiery_soul'
import { lagunaBlade } from './spells/laguna_blade'

export const lina = simpleHero({
  id: 'lina',
  name: 'Lina',
  baseHero: 'hero_gigawatt',
  model: 'lina',
  // The catalogue's second attack is a taunt (chancegame_rewarded); hers are attack1 and attack2.
  attack: dotaAttack('lina', { anims: ['attack1_anim', 'attack2_anim'] }),
  spells: [dragonSlave, lightStrikeArray, fierySoul, lagunaBlade],
  greeting: 'Lina: 1 Dragon Slave · 2 Light Strike Array · 3 Fiery Soul (passive) · 4 Laguna Blade',
})
