// Arc Warden, played on hero_gigawatt (movement, gun, hitboxes) with 4
// abilities on Ability 1-4, and his Dota attack (an arc bolt) on Fire.
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { flux } from './spells/flux'
import { magneticField } from './spells/magnetic_field'
import { sparkWraith } from './spells/spark_wraith'
import { tempestDouble } from './spells/tempest_double'

export const arcWarden = simpleHero({
  id: 'arc_warden',
  name: 'Arc Warden',
  baseHero: 'hero_gigawatt',
  model: 'arc_warden',
  // The catalogue's second attack is the fast one; he alternates two hands.
  attack: dotaAttack('arc_warden', { anims: ['aw_attack', 'aw_attack2'] }),
  spells: [flux, magneticField, sparkWraith, tempestDouble],
  greeting: 'Arc Warden: 1 Flux · 2 Magnetic Field · 3 Spark Wraith · 4 Tempest Double',
})
