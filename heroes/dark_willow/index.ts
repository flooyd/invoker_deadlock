// Dark Willow, played on hero_gigawatt (movement, gun, hitboxes) with Bramble
// Maze, Shadow Realm, Cursed Crown and Bedlam on Ability 1-4, and her Dota
// attack (a dark bolt from her lantern) on Fire.
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { bedlam } from './spells/bedlam'
import { brambleMaze } from './spells/bramble_maze'
import { cursedCrown } from './spells/cursed_crown'
import { shadowRealm } from './spells/shadow_realm'

export const darkWillow = simpleHero({
  id: 'dark_willow',
  name: 'Dark Willow',
  baseHero: 'hero_gigawatt',
  model: 'dark_willow',
  attack: dotaAttack('dark_willow', { anims: ['attack', 'attack_fast'] }),
  spells: [brambleMaze, shadowRealm, cursedCrown, bedlam],
  greeting: 'Dark Willow: 1 Bramble Maze · 2 Shadow Realm · 3 Cursed Crown · 4 Bedlam',
})
