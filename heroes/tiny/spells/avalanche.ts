// Avalanche: Tiny hurls a mass of rock at the crosshair (up to 600 away).
// Where it lands it tumbles for 1.5 s, hitting every enemy within 370 every
// 0.3 s with damage and a short stun that it keeps renewing, as in Dota.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { addTicker, soundAtPoint } from '../../../core/effects'
import { add, distance, flat, scale, sub } from '../../../core/math'
import { stun } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { groundPoint, handOf } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const range = 600
const radius = 370
const seconds = 1.5
const interval = 0.3
const damage = 360
const stunEach = 0.3
const flySpeed = 1500
const flyFx = dotaFx('particles/units/heroes/hero_tiny/tiny_avalanche_projectile.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf')
const groundFx = dotaFx('particles/units/heroes/hero_tiny/tiny_avalanche.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')

export const avalanche: SimpleSpell = {
  id: 'avalanche',
  name: 'Avalanche',
  short: `Rocks at the crosshair: ${damage} over ${seconds}s to enemies within ${radius}, stunning them throughout.`,
  cooldown: 14,
  color: '#b0a088',
  icon: dotaIcon('tiny_avalanche'),
  anim: 'tiny_04_avalanche_alt',
  animSeconds: 0.7,
  cast(ctx) {
    const { player, team } = ctx
    const target = groundPoint(ctx, range)
    const from = handOf(ctx)
    const dir = flat(sub(target, from))
    const flight = Math.max(0.15, distance(from, target) / flySpeed)
    const fly = play(flyFx, from, { points: { 1: scale(dir, flySpeed) } })
    // Dota's Avalanche sound is the whole 3 s rumble, at the spot.
    soundAtPoint(target, dotaSound('Ability.Avalanche', 'Lash.A4.Death.Slam.Throw'), 4)
    let t = 0
    let landed = false
    let next = 0
    const ticks = Math.round(seconds / interval)
    let done = 0
    addTicker((_now, dt) => {
      t += dt
      if (!landed) {
        const k = Math.min(1, t / flight)
        fly.move(add(from, scale(sub(target, from), k)))
        if (k < 1) return true
        landed = true
        fly.remove()
        play(groundFx, target, { points: { 1: { x: radius, y: 0, z: 0 } }, seconds: seconds + 1 })
        t = 0
      }
      while (t >= next && done < ticks) {
        next += interval
        const hit = inRadius(team, target, radius)
        for (const e of hit) {
          hurt(player, e.entity, damage / ticks, 'Avalanche')
          stun(e.entity, stunEach)
        }
        done++
      }
      return done < ticks
    })
    return true
  },
}
