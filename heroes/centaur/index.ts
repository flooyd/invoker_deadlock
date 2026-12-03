// Centaur Warrunner, played on hero_atlas (movement, gun, hitboxes) with 4
// abilities on Ability 1-4, and his Dota attack (a great-blade swing) on
// Fire. Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { hoofStomp } from './spells/hoof_stomp'
import { doubleEdge } from './spells/double_edge'
import { retaliate } from './spells/retaliate'
import { stampede } from './spells/stampede'

export const centaur = simpleHero({
  id: 'centaur',
  name: 'Centaur Warrunner',
  baseHero: 'hero_atlas',
  model: 'centaur',
  attack: dotaAttack('centaur', { anims: ['attack_anim', 'attackb_anim', 'attackc_anim'] }),
  spells: [hoofStomp, doubleEdge, retaliate, stampede],
  greeting: 'Centaur Warrunner: 1 Hoof Stomp · 2 Double Edge · 3 Retaliate (passive) · 4 Stampede',
})
