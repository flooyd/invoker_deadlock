// Zeus, played on hero_gigawatt (movement, gun, hitboxes) with 4 abilities on
// Ability 1-4, and his Dota attack (a bolt of lightning from his hand) on Fire.
// Static Field, his innate, has no key: every spell's damage goes through
// zap() (static_field.ts), which adds it. Scaffolded by scripts/new-hero.mjs;
// see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { arcLightning } from './spells/arc_lightning'
import { lightningBolt } from './spells/lightning_bolt'
import { heavenlyJump } from './spells/heavenly_jump'
import { thundergodsWrath } from './spells/thundergods_wrath'
import { staticPct } from './static_field'

export const zuus = simpleHero({
  id: 'zuus',
  name: 'Zeus',
  baseHero: 'hero_gigawatt',
  model: 'zuus',
  // The catalogue's second attack (lightning_attack) is the arcana's; his own are attack and attack2.
  attack: dotaAttack('zuus', { anims: ['attack', 'attack2'] }),
  spells: [arcLightning, lightningBolt, heavenlyJump, thundergodsWrath],
  greeting: `Zeus: 1 Arc Lightning · 2 Lightning Bolt · 3 Heavenly Jump · 4 Thundergod's Wrath · Static Field: spells take ${staticPct * 100}% of current health`,
})
