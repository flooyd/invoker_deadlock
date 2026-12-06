// Tidehunter, played on hero_atlas (movement, gun, hitboxes) with 4 abilities
// on Ability 1-4, and his Dota attack (an anchor swing) on Fire.
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { dotaLook, simpleHero } from '../simple'
import { anchorSmash } from './spells/anchor_smash'
import { gush } from './spells/gush'
import { krakenShell } from './spells/kraken_shell'
import { ravage } from './spells/ravage'

export const tidehunter = simpleHero({
  id: 'tidehunter',
  name: 'Tidehunter',
  baseHero: 'hero_atlas',
  // The catalogue picked the arcana's swim (dive_run_anim) and fish swing; his own run and anchor swings.
  model: dotaLook('tidehunter', { run: 'run_anim' }),
  attack: dotaAttack('tidehunter', { anims: ['attack1_anim', 'attack_alt_anim'] }),
  spells: [gush, krakenShell, anchorSmash, ravage],
  greeting: 'Tidehunter: 1 Gush · 2 Kraken Shell · 3 Anchor Smash · 4 Ravage',
})
