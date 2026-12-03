// Chaos Knight, played on hero_atlas (movement, gun, hitboxes) with 4
// abilities on Ability 1-4, and his Dota attack (a flail from horseback) on
// Fire. Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { chaosBolt } from './spells/chaos_bolt'
import { realityRift } from './spells/reality_rift'
import { chaosStrike } from './spells/chaos_strike'
import { phantasm } from './spells/phantasm'

export const chaosKnight = simpleHero({
  id: 'chaos_knight',
  name: 'Chaos Knight',
  baseHero: 'hero_atlas',
  model: 'chaos_knight',
  attack: dotaAttack('chaos_knight', { anims: ['attack_anim', 'attack_alt1_anim'] }),
  spells: [chaosBolt, realityRift, chaosStrike, phantasm],
  greeting: 'Chaos Knight: 1 Chaos Bolt · 2 Reality Rift · 3 Chaos Strike (passive) · 4 Phantasm',
})
