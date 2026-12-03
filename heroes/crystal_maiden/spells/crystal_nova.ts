// Crystal Nova: a burst of frost erupts at the crosshair, damaging and
// slowing every enemy caught in it. Dota's top level: 700 range, 425 radius,
// 260 damage, 50% slow for 4 s, 8 s cooldown.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { slow } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import { groundPoint } from '../../common'
import type { SimpleSpell } from '../../simple'

const range = 700
const radius = 425
const damage = 260
const slowSeconds = 4
const slowFactor = 0.5
const nova = dotaFx('particles/units/heroes/hero_crystalmaiden/maiden_crystal_nova.vpcf', 'particles/abilities/kelvin/kelvin_ice_grenade_explode_v2.vpcf')
const chill = dotaFx('particles/generic_gameplay/generic_slowed_cold.vpcf', 'particles/abilities/kelvin/kelvin_ice_grenade_slow.vpcf')

export const crystalNova: SimpleSpell = {
  id: 'crystal_nova',
  name: 'Crystal Nova',
  short: `${damage} dmg in ${radius}u at the crosshair, ${Math.round((1 - slowFactor) * 100)}% slow for ${slowSeconds}s.`,
  cooldown: 8,
  color: '#8fd8ff',
  icon: dotaIcon('crystal_maiden_crystal_nova'),
  anim: 'nova_anim',
  animSeconds: 0.5,
  cast(ctx) {
    const at = groundPoint(ctx, range)
    play(nova, at, { points: { 1: { x: radius, y: 2, z: radius } }, seconds: 2.5 })
    sound(ctx.pawn.entity, dotaSound('Hero_Crystal.CrystalNova', 'Kelvin.IceGrenade.Explode'))
    for (const t of inRadius(ctx.team, at, radius)) {
      hurt(ctx.player, t.entity, damage, 'Crystal Nova')
      slow(t.entity, slowSeconds, slowFactor)
      play(chill, t.position, { parent: t.entity, seconds: slowSeconds })
    }
    return true
  },
}
