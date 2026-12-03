// Broodmother, played on hero_atlas (movement, gun, hitboxes) with 4
// abilities on Ability 1-4, and her Dota attack (a bite) on Fire.
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { insatiableHunger } from './spells/insatiable_hunger'
import { spinWeb } from './spells/spin_web'
import { incapacitatingBite } from './spells/incapacitating_bite'
import { spawnSpiderlings } from './spells/spawn_spiderlings'

export const broodmother = simpleHero({
  id: 'broodmother',
  name: 'Broodmother',
  baseHero: 'hero_atlas',
  model: 'broodmother',
  attack: dotaAttack('broodmother', { anims: ['broodmother_attack_anim', 'broodmother_attack1_right_anim', 'broodmother_attack2_left_anim'] }),
  spells: [insatiableHunger, spinWeb, incapacitatingBite, spawnSpiderlings],
  greeting: 'Broodmother: 1 Insatiable Hunger · 2 Spin Web · 3 Incapacitating Bite (passive) · 4 Spawn Spiderlings',
})
