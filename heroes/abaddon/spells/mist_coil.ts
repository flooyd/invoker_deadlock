// Mist Coil: Abaddon looses a coil of deathly mist at the unit under the
// crosshair: an allied hero there is healed for 320 and sped up, an enemy is
// hurt for 320 and slowed. It costs Abaddon 40% of that in health (never
// below 1).
//
// Dota's top level: 625 range, 320 damage or heal, 60% move speed change for
// 1 s, 40% of it in health, 5 s cooldown. The look is Dota's
// abaddon_death_coil flying to the unit (core/homing: CP1 the unit, CP2 the
// speed) and abaddon_death_coil_explosion there, with DeathCoil.Cast and
// DeathCoil.Target.
import { damage } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, playIf } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { homing } from '../../../core/homing'
import { haste, slow } from '../../../core/status'
import { dotaIcon } from '../../../hud/icons'
import { alliedHeroes, chest, groundPoint, pickTarget } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'
import { curseHit } from './curse_of_avernus'

const range = 625
const amount = 320
const cost = 0.4
const speed = 1300
const coil = dotaFx('particles/units/heroes/hero_abaddon/abaddon_death_coil.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const burst = dotaOnly('particles/units/heroes/hero_abaddon/abaddon_death_coil_explosion.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Abaddon.DeathCoil.Cast', 'Abrams.Melee.Swing'),
  target: dotaSound('Hero_Abaddon.DeathCoil.Target', 'Damage.Send.Crit'),
}

export const mistCoil: SimpleSpell = {
  id: 'mist_coil',
  name: 'Mist Coil',
  short: `A coil at the unit under the crosshair: heals an ally ${amount} or hurts an enemy ${amount}; costs you ${amount * cost} health.`,
  cooldown: 5,
  color: '#4fd0d8',
  icon: dotaIcon('abaddon_death_coil'),
  anim: 'death_coil_anim',
  animSeconds: 0.4,
  cast(ctx) {
    const foe = pickTarget(ctx, range, 15)
    const friend = foe ? undefined : alliedHeroes(ctx.team, groundPoint(ctx, range), 200).find((a) => a.entity !== ctx.pawn.entity)
    const target = foe?.entity ?? friend?.entity
    if (target === undefined) return 'No one to coil'
    const { player, team } = ctx
    sound(ctx.pawn.entity, SOUND.cast)
    // The price, in Abaddon's own health; it never kills him.
    const price = Math.min(amount * cost, ctx.pawn.health - 1)
    if (price > 0) damage({ victim: ctx.pawn.entity, amount: price })
    homing({
      fx: coil,
      from: chest(ctx.pawn, 60),
      target,
      team: foe ? team : -1,
      speed,
      arrive(at, alive) {
        playIf(burst, at, { points: { 1: at }, seconds: 1.5 })
        if (!alive) return
        sound(target, SOUND.target)
        if (foe) {
          hurt(player, target, amount, 'Mist Coil')
          slow(target, 1, 0.4)
          curseHit(player, target)
        } else if (friend) {
          friend.player.heal(amount)
          haste(target, 1)
        }
      },
    })
    return true
  },
}
