// Chaos Bolt: Chaos Knight hurls a bolt of chaos at the enemy under the
// crosshair. It stuns for 2 to 3.25 s and deals 180 to 410 damage, at
// random: the longer the stun, the less the damage.
//
// Dota's top level: 600 range, 2-3.25 s stun, 180-410 damage (inversely
// linked), 700 speed, 10 s cooldown. The look is Dota's
// chaos_knight_chaos_bolt flying to it (core/homing), with ChaosBolt.Cast
// and ChaosBolt.Impact.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { homing } from '../../../core/homing'
import { stun } from '../../../core/status'
import { dotaIcon } from '../../../hud/icons'
import { handOf, pickTarget } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const range = 600
const speed = 700
const stunMin = 2
const stunMax = 3.25
const damageMin = 180
const damageMax = 410
const bolt = dotaFx('particles/units/heroes/hero_chaos_knight/chaos_knight_chaos_bolt.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const SOUND = {
  cast: dotaSound('Hero_ChaosKnight.ChaosBolt.Cast', 'Abrams.Melee.Swing'),
  impact: dotaSound('Hero_ChaosKnight.ChaosBolt.Impact', 'Damage.Send.Crit'),
}

export const chaosBolt: SimpleSpell = {
  id: 'chaos_bolt',
  name: 'Chaos Bolt',
  short: `A bolt at an enemy: a ${stunMin}-${stunMax}s stun and ${damageMin}-${damageMax} damage, at random (long stun, less damage).`,
  cooldown: 10,
  color: '#ff6a00',
  icon: dotaIcon('chaos_knight_chaos_bolt'),
  anim: 'chaosbolt_anim',
  animSeconds: 0.4,
  cast(ctx) {
    const target = pickTarget(ctx, range, 15)
    if (!target) return 'No enemy in range'
    const { player, team } = ctx
    sound(ctx.pawn.entity, SOUND.cast)
    homing({
      fx: bolt,
      from: handOf(ctx),
      target: target.entity,
      team,
      speed,
      arrive(_at, alive) {
        if (!alive) return
        const roll = Math.random()
        sound(target.entity, SOUND.impact)
        stun(target.entity, stunMin + (stunMax - stunMin) * roll)
        hurt(player, target.entity, damageMax - (damageMax - damageMin) * roll, 'Chaos Bolt')
      },
    })
    return true
  },
}
