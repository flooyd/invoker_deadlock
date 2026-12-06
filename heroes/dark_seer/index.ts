// Dark Seer, played on hero_atlas (movement, gun, hitboxes) with 4 abilities
// on Ability 1-4, and his Dota attack (a glowing-fisted punch) on Fire.
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { ionShell } from './spells/ion_shell'
import { surge } from './spells/surge'
import { vacuum } from './spells/vacuum'
import { wallOfReplica } from './spells/wall_of_replica'

export const darkSeer = simpleHero({
  id: 'dark_seer',
  name: 'Dark Seer',
  baseHero: 'hero_atlas',
  model: 'dark_seer',
  // His two punches; the catalogue's attack_normal_punch is the Scepter's Normal Punch.
  attack: dotaAttack('dark_seer', { anims: ['attack_anim', 'attack_alt1_anim'] }),
  spells: [vacuum, ionShell, surge, wallOfReplica],
  greeting: 'Dark Seer: 1 Vacuum · 2 Ion Shell · 3 Surge · 4 Wall of Replica',
})
