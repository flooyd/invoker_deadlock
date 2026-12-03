// EMP (WWW): a charge gathers where you aim, then bursts. Dota's version burns
// mana; Deadlock has none to burn, so it deals damage and staggers instead.
//
// Dota's own effect (invoker_emp) is the charge, sized by control point 1's
// x; its burst is its end cap, so removing it after the delay plays it. The
// Deadlock stand-ins also take their radius from control point 1 (sized()).
import { after } from 'modlock'

import { groundAt } from '../../../core/aim'
import { play } from '../../../core/dotafx'
import { fx, sized, sound, soundAtPoint } from '../../../core/effects'
import { slow } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { hurt } from '../../spell'
import type { InvokerSpell } from '../context'
import { DOTA, FX, SOUND } from '../fx'
import { dotaIcon } from '../../../hud/icons'

const range = 2400
const delay = 2.9
const radius = 650
const damage = 260

export const emp: InvokerSpell = {
  id: 'emp',
  icon: dotaIcon('invoker_emp'),
  name: 'E.M.P.',
  short: `Charge at the crosshair bursts after ${delay}s: ${damage} dmg in ${radius}u.`,
  cooldown: 24,
  anim: 'emp',
  animSeconds: 0.6,
  color: '#b88bff',
  cast(ctx) {
    const point = groundAt(ctx.aim(range).point)
    const charge = DOTA.emp ? play(DOTA.emp, point, { points: { 1: { x: radius, y: 0, z: 0 } } }) : undefined
    if (!charge) fx(FX.empCharge, point, delay, sized(radius))
    sound(ctx.pawn.entity, SOUND.empCast)
    soundAtPoint(point, SOUND.empCharge, delay)
    const { player, team } = ctx
    after(delay, () => {
      if (charge) charge.remove()
      else fx(FX.empBlast, point, 3, sized(radius))
      soundAtPoint(point, SOUND.empBlast)
      for (const t of inRadius(team, point, radius)) {
        hurt(player, t.entity, damage, 'E.M.P.')
        slow(t.entity, 1.5, 0.5)
      }
    })
    return true
  },
}
