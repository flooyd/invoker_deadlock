// Chaos Strike (passive): a third of Chaos Knight's blows are critical, for
// 120% to 270% damage at random, and heal him for 60% of what they deal.
//
// Dota's top level: 33% chance, 120-270% critical, 60% lifesteal on the
// critical blow, his illusions too (the mod's phantasms are AI units, so
// theirs don't crit). The look is Dota's chaos_knight_weapon_blur_critical
// on him and chaos_knight_crit_tgt on the struck, with ChaosStrike.
import { dotaSound } from '../../../core/dotasound'
import { dotaOnly, playIf } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { dotaIcon } from '../../../hud/icons'
import type { SimpleSpell } from '../../simple'

const chance = 1 / 3
const critMin = 1.2
const critMax = 2.7
const lifesteal = 0.6
const blur = dotaOnly('particles/units/heroes/hero_chaos_knight/chaos_knight_weapon_blur_critical.vpcf')
const struck = dotaOnly('particles/units/heroes/hero_chaos_knight/chaos_knight_crit_tgt.vpcf')
const strikeSound = dotaSound('Hero_ChaosKnight.ChaosStrike', 'Damage.Send.Crit')

export const chaosStrike: SimpleSpell = {
  id: 'chaos_strike',
  name: 'Chaos Strike',
  short: `Passive: ${Math.round(chance * 100)}% of blows crit for ${critMin * 100}-${critMax * 100}% and heal you ${lifesteal * 100}% of it.`,
  cooldown: 0,
  passive: true,
  color: '#ff4500',
  icon: dotaIcon('chaos_knight_chaos_strike'),
  cast() {
    return 'Chaos Strike is passive'
  },
  modifyAttack(amount, target, ctx) {
    if (Math.random() >= chance) return amount
    const dealt = amount * (critMin + (critMax - critMin) * Math.random())
    playIf(blur, ctx.pawn.position, { parent: ctx.pawn.entity, seconds: 0.6 })
    playIf(struck, target.position, { parent: target.entity, seconds: 1 })
    sound(target.entity, strikeSound)
    if (ctx.pawn.health < ctx.pawn.maxHealth) ctx.player.heal(dealt * lifesteal)
    return dealt
  },
}
