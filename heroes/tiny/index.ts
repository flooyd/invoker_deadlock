// Tiny on hero_atlas (Abrams, a melee brawler: movement, hitboxes), fully
// grown (Grow at its last level: models.gen.ts tiny_04), with his Dota punches
// on fire. Avalanche, Toss, Tree Grab (press again: Tree Throw) and Grow
// (passive) on Ability 1-4, as in Dota's order.
import { simpleHero } from '../simple'
import { avalanche } from './spells/avalanche'
import { grow } from './spells/grow'
import { toss } from './spells/toss'
import { treeGrab } from './spells/tree_grab'

export const tiny = simpleHero({
  id: 'tiny',
  name: 'Tiny',
  baseHero: 'hero_atlas',
  model: 'tiny_04',
  spells: [avalanche, toss, treeGrab, grow],
  // Sounds borrowed from Lash (the throws); Abrams' landings are the base hero's.
  precacheHeroes: ['hero_atlas', 'hero_lash'],
})
