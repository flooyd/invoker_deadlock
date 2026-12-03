// Anti-Mage, played on hero_atlas (movement, gun, hitboxes) with 4 abilities
// on Ability 1-4, and his Dota attack (twin glaives) on Fire.
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { manaBreak } from './spells/mana_break'
import { blink } from './spells/blink'
import { counterspell } from './spells/counterspell'
import { manaVoid } from './spells/mana_void'

export const antimage = simpleHero({
  id: 'antimage',
  name: 'Anti-Mage',
  baseHero: 'hero_atlas',
  model: 'antimage',
  attack: dotaAttack('antimage', { anims: ['attack_anim', 'attack1_anim', 'attack2_anim'] }),
  spells: [manaBreak, blink, counterspell, manaVoid],
  greeting: 'Anti-Mage: 1 Mana Break · 2 Blink · 3 Counterspell · 4 Mana Void',
})
