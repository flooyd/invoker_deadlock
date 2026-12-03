// Arcane Aura (passive): in Dota it gives mana; here, with no mana, all of
// Crystal Maiden's cooldowns recover a quarter faster.
import { dotaIcon } from '../../../hud/icons'
import type { SimpleSpell } from '../../simple'

const scale = 0.75

export const arcaneAura: SimpleSpell = {
  id: 'arcane_aura',
  name: 'Arcane Aura',
  short: `Passive: your cooldowns are ${Math.round((1 - scale) * 100)}% shorter.`,
  cooldown: 0,
  color: '#7fb8ff',
  icon: dotaIcon('crystal_maiden_brilliance_aura'),
  passive: true,
  cooldownScale: scale,
  cast: () => 'Arcane Aura is passive',
}
