// Bounty Hunter, played on hero_atlas (movement, gun, hitboxes) with 4
// abilities on Ability 1-4, and his Dota attack (blade swings) on Fire.
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { shurikenToss } from './spells/shuriken_toss'
import { jinada } from './spells/jinada'
import { shadowWalk } from './spells/shadow_walk'
import { track } from './spells/track'

export const bountyHunter = simpleHero({
  id: 'bounty_hunter',
  name: 'Bounty Hunter',
  baseHero: 'hero_atlas',
  model: 'bounty_hunter',
  attack: dotaAttack('bounty_hunter', { anims: ['attack_anim', 'attack_alt_a_anim', 'attack_alt_b_anim', 'attack_alt_c_anim'] }),
  spells: [shurikenToss, jinada, shadowWalk, track],
  greeting: 'Bounty Hunter: 1 Shuriken Toss · 2 Jinada (passive) · 3 Shadow Walk · 4 Track',
})
