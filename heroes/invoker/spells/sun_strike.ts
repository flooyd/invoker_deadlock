// Sun Strike (EEE): a beam lands on the street under your crosshair after a
// short warning. Third-person version of Dota's global point target: aim
// anywhere you can see, up to 6000 units.
//
// Dota's own effects: the ring that warns (invoker_sun_strike_team) and the
// beam (invoker_sun_strike), both sized by control point 1's x.
import { after } from 'modlock'

import { groundAt } from '../../../core/aim'
import { play } from '../../../core/dotafx'
import { fx, sized, soundAtPoint } from '../../../core/effects'
import { inRadius } from '../../../core/targeting'
import { hurt } from '../../spell'
import type { InvokerSpell } from '../context'
import { DOTA, FX, SOUND } from '../fx'
import { dotaIcon } from '../../../hud/icons'

const range = 6000
const delay = 1.7
const radius = 175
const damage = 400

export const sunStrike: InvokerSpell = {
  id: 'sun_strike',
  icon: dotaIcon('invoker_sun_strike'),
  name: 'Sun Strike',
  short: `Beam at the crosshair after ${delay}s: ${damage} dmg in ${radius}u.`,
  cooldown: 22,
  anim: 'sun_strike',
  animSeconds: 0.7,
  color: '#ffb02e',
  cast(ctx) {
    const point = groundAt(ctx.aim(range).point)
    const size = { 1: { x: radius, y: 0, z: 0 } }
    if (DOTA.sunWarn) play(DOTA.sunWarn, point, { points: size, seconds: delay })
    else fx(FX.sunWarn, point, delay + 0.2, sized(radius))
    soundAtPoint(point, SOUND.sunCast)
    const { player, team } = ctx
    after(delay, () => {
      if (DOTA.sunStrike) {
        play(DOTA.sunStrike, point, { points: size, seconds: 5 })
      } else {
        fx(FX.sunBolt, point, 3, sized(radius, 2))
        fx(FX.sunBlast, point, 3)
      }
      soundAtPoint(point, SOUND.sunBlast)
      for (const t of inRadius(team, point, radius)) hurt(player, t.entity, damage, 'Sun Strike')
    })
    return true
  },
}
