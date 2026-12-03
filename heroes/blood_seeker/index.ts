// Bloodseeker, played on hero_atlas (movement, gun, hitboxes) with 4 abilities
// on Ability 1-4, and his Dota attack (twin-blade swings) on Fire.
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md. His model folder
// is blood_seeker, Dota's hero name bloodseeker (npc files, sounds, voice).
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { bloodrage } from './spells/bloodrage'
import { bloodRite } from './spells/blood_rite'
import { thirst } from './spells/thirst'
import { rupture } from './spells/rupture'

export const bloodSeeker = simpleHero({
  id: 'blood_seeker',
  name: 'Bloodseeker',
  baseHero: 'hero_atlas',
  model: 'blood_seeker',
  attack: dotaAttack('blood_seeker', { anims: ['attack_alt_anim', 'attack2_alt_anim', 'attack3_anim'] }),
  spells: [bloodrage, bloodRite, thirst, rupture],
  greeting: 'Bloodseeker: 1 Bloodrage · 2 Blood Rite · 3 Thirst (passive) · 4 Rupture',
})
