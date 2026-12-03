// Thunder Clap: Brewmaster slams the ground, damaging and slowing every enemy
// around him. Dota's top level: 320 damage, 50% slow for 4.25 s, 12 s cooldown;
// each enemy caught plays ThunderClap.Target.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { slow } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const radius = 400
const damage = 320
const slowSeconds = 4.25
const targetSound = dotaSound('Hero_Brewmaster.ThunderClap.Target', '')
const slowFactor = 0.5
const clap = dotaFx('particles/units/heroes/hero_brewmaster/brewmaster_thunder_clap.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const debuff = dotaFx('particles/units/heroes/hero_brewmaster/brewmaster_thunder_clap_debuff.vpcf', 'particles/generic/generic_slow_debuff.vpcf')

export const thunderClap: SimpleSpell = {
  id: 'thunder_clap',
  name: 'Thunder Clap',
  short: `${damage} dmg in ${radius}u around you, ${Math.round((1 - slowFactor) * 100)}% slow for ${slowSeconds}s.`,
  cooldown: 12,
  color: '#e8c070',
  icon: dotaIcon('brewmaster_thunder_clap'),
  anim: 'Thunderclap_anim',
  animSeconds: 0.6,
  cast(ctx) {
    const at = ctx.pawn.position
    play(clap, at, { points: { 1: { x: radius, y: radius, z: radius } }, seconds: 2 })
    sound(ctx.pawn.entity, dotaSound('Hero_Brewmaster.ThunderClap', 'Chessmaster.Queen.Slam'))
    for (const [i, t] of inRadius(ctx.team, at, radius).entries()) {
      hurt(ctx.player, t.entity, damage, 'Thunder Clap')
      if (i < 3) sound(t.entity, targetSound)
      slow(t.entity, slowSeconds, slowFactor)
      play(debuff, t.position, { parent: t.entity, seconds: slowSeconds })
    }
    return true
  },
}
