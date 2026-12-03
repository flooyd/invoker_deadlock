// Rebound: Marci bounds to the spot at the crosshair, or to an allied hero
// there and springs on past it, and lands on her enemies: 300 damage and a
// 1.7 s stun to all within 275.
//
// Dota's top level: 750 range (to an allied unit), a spring of up to 350
// beyond it, 300 damage, 1.7 s stun, 12 s cooldown. Dota needs an ally to
// bounce from; here she bounds straight to the spot when there is none (most
// of the mod's fights have no allied hero). The look is Dota's
// marci_rebound_charge_projectile streaking ahead of her (CP1 its velocity),
// marci_rebound_bounce off the ally, marci_rebound_bounce_impact where she
// lands, with Rebound.Cast, Rebound.Leap and Rebound.Impact.
import { after, type Vector } from 'modlock'

import { floorAt } from '../../../core/aim'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf } from '../../../core/dotafx'
import { sound, soundAtPoint } from '../../../core/effects'
import { add, flat, scale, sub } from '../../../core/math'
import { stun } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { alliedHeroes, groundPoint } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const range = 750
const spring = 350
const damage = 300
const radius = 275
const stunSeconds = 1.7
const leapSeconds = 0.35
const streak = dotaFx('particles/units/heroes/hero_marci/marci_rebound_charge_projectile.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const bounce = dotaOnly('particles/units/heroes/hero_marci/marci_rebound_bounce.vpcf')
const impact = dotaOnly('particles/units/heroes/hero_marci/marci_rebound_bounce_impact.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Marci.Rebound.Cast', 'Abrams.Melee.Swing'),
  leap: dotaSound('Hero_Marci.Rebound.Leap', ''),
  impact: dotaSound('Hero_Marci.Rebound.Impact', 'Damage.Send.Crit'),
}

export const rebound: SimpleSpell = {
  id: 'rebound',
  name: 'Rebound',
  short: `Bound up to ${range}u (off an ally there, ${spring}u further) and land for ${damage} damage and a ${stunSeconds}s stun within ${radius}u.`,
  cooldown: 12,
  color: '#f0a040',
  icon: dotaIcon('marci_companion_run'),
  anim: 'marci_cast_companion_lunge_leap',
  animSeconds: 0.6,
  cast(ctx) {
    const aimed = groundPoint(ctx, range)
    const dir = flat(ctx.aim(range).dir)
    const ally = alliedHeroes(ctx.team, aimed, 160).find((a) => a.entity !== ctx.pawn.entity)
    const leap = (from: Vector, to: Vector) => {
      const d = sub(to, from)
      const v = scale({ x: d.x, y: d.y, z: 0 }, 1 / leapSeconds)
      play(streak, from, { points: { 1: v, 2: { x: Math.hypot(v.x, v.y), y: 0, z: 0 } }, seconds: leapSeconds + 0.1 })
    }
    sound(ctx.pawn.entity, SOUND.cast)
    const angles = ctx.pawn.eyeAngles
    const { player, team } = ctx
    const landAt = (to: Vector) => {
      player.teleport(to, angles)
      playIf(impact, to, { points: { 1: to, 10: to }, seconds: 2 })
      soundAtPoint(to, SOUND.impact, 2)
      for (const t of inRadius(team, to, radius)) {
        hurt(player, t.entity, damage, 'Rebound')
        stun(t.entity, stunSeconds)
      }
    }
    if (!ally) {
      leap(ctx.pawn.position, aimed)
      sound(ctx.pawn.entity, SOUND.leap)
      after(leapSeconds, () => landAt(aimed))
      return true
    }
    // Off the ally and on.
    const guess = add(ally.position, scale(dir, spring))
    const on = floorAt(guess, 200, 400) ?? guess
    leap(ctx.pawn.position, ally.position)
    after(leapSeconds, () => {
      player.teleport(ally.position, angles)
      playIf(bounce, ally.position, { seconds: 1.5 })
      sound(ally.entity, SOUND.leap)
      leap(ally.position, on)
      after(leapSeconds, () => landAt(on))
    })
    return true
  },
}
