// Rocket Flare: Clockwerk fires a rocket from his back to the spot under the
// crosshair, anywhere he can see. It arcs over and bursts: every enemy within
// 600 takes 200 and is stopped dead for 0.4 s, and the flare burns over the
// spot for 6 s.
//
// Dota's top level: global range, 600 radius, 2250 a second, 200 magical
// damage, a 100% slow for 0.4 s (a root here: nothing moves either way),
// 0.3 s cast point, 14 s cooldown (10 here). Dota's flare also gives 6 s of
// vision over the spot; the mod has no vision to give, so only its light
// shows. "Global" is as far as the crosshair reaches (8000 here). The look is
// Dota's: rattletrap_rocket_flare, a tracking projectile (CP0 his back, CP1
// the spot, CP2.x the speed; it arcs to CP4 by itself),
// rattletrap_rocket_flare_explosion on the spot (CP3), and
// rattletrap_rocket_flare_illumination over the spot (CP1.x
// its seconds), with Hero_Rattletrap.Rocket_Flare.Fire and .Explode.
import { after } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf } from '../../../core/dotafx'
import { sound, soundAtPoint } from '../../../core/effects'
import { distance } from '../../../core/math'
import { root } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { groundPoint } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const range = 8000
const radius = 600
const speed = 2250
const damage = 200
const stopSeconds = 0.4
const lightSeconds = 6
const castPoint = 0.3
/** back is how high above his feet the rocket leaves (Dota's attach_rocket, on his back). */
const back = 130
const flareFx = dotaFx('particles/units/heroes/hero_rattletrap/rattletrap_rocket_flare.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const burstFx = dotaOnly('particles/units/heroes/hero_rattletrap/rattletrap_rocket_flare_explosion.vpcf')
const lightFx = dotaOnly('particles/units/heroes/hero_rattletrap/rattletrap_rocket_flare_illumination.vpcf')
const SOUND = {
  fire: dotaSound('Hero_Rattletrap.Rocket_Flare.Fire', 'Damage.Send.Crit'),
  explode: dotaSound('Hero_Rattletrap.Rocket_Flare.Explode', 'Damage.Send.Crit'),
}

export const rocketFlare: SimpleSpell = {
  id: 'rocket_flare',
  name: 'Rocket Flare',
  short: `A rocket to the spot under the crosshair (any range): ${damage} dmg within ${radius}u and they stop for ${stopSeconds}s.`,
  cooldown: 10,
  color: '#ff7a3a',
  icon: dotaIcon('rattletrap_rocket_flare'),
  anim: 'rocketFlare_anim',
  animSeconds: 0.97,
  cast(ctx) {
    const target = groundPoint(ctx, range)
    const { player, team } = ctx
    after(castPoint, () => {
      const me = player.pawn()
      if (!me || me.health <= 0) return
      const from = { ...me.position, z: me.position.z + back }
      const flight = distance(from, target) / speed
      sound(me.entity, SOUND.fire)
      const rocket = play(flareFx, from, { points: { 1: target, 2: { x: speed, y: 0, z: 0 } } })
      after(flight, () => {
        // The rocket's own end cap is this burst, but it bursts where the
        // arc has got to: kill it and burst on the spot (CP3).
        rocket.remove(true)
        playIf(burstFx, target, { points: { 3: target }, seconds: 3 })
        soundAtPoint(target, SOUND.explode, 3)
        playIf(lightFx, target, { points: { 1: { x: lightSeconds, y: 0, z: 0 } }, seconds: lightSeconds })
        for (const t of inRadius(team, target, radius)) {
          hurt(player, t.entity, damage, 'Rocket Flare')
          root(t.entity, stopSeconds)
        }
      })
    })
    return true
  },
}
