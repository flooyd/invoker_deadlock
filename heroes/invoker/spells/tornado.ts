// Tornado (WWQ): a twister travels along your aim, hugging the ground, and
// throws every enemy it touches into the air. They land and take damage.
//
// Dota's own twister (invoker_tornado) flies itself: control point 1 is its
// velocity, and it hugs the ground on the client. The mod runs the same path
// on the server for the hits, and removes the particle where its own stops
// (a wall, the end of the run). Lifted units get Dota's small whirl.
import { after, log } from 'modlock'

import { floorAt } from '../../../core/aim'
import { play, playIf } from '../../../core/dotafx'
import { loopSound } from '../../../core/dotasound'
import { addTicker, fx, marker, sized, sound } from '../../../core/effects'
import { add, flat, scale } from '../../../core/math'
import { lift } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { hurt } from '../../spell'
import type { InvokerSpell } from '../context'
import { DOTA, FX, SOUND } from '../fx'
import { dotaIcon } from '../../../hud/icons'

const speed = 1100
const travel = 2200
const width = 190
const liftSeconds = 1.6
const damage = 150

export const tornado: InvokerSpell = {
  id: 'tornado',
  icon: dotaIcon('invoker_tornado'),
  name: 'Tornado',
  short: `Twister along your aim (${travel}u): lifts ${liftSeconds}s, then ${damage} dmg.`,
  cooldown: 20,
  anim: 'tornado',
  animSeconds: 0.6,
  color: '#c9f2ff',
  cast(ctx) {
    const dir = flat(ctx.aim(1000).dir)
    let pos = add(ctx.pawn.position, scale(dir, 80))
    const twister = DOTA.tornado ? play(DOTA.tornado, pos, { points: { 1: scale(dir, speed) } }) : undefined
    const standIn = twister ? undefined : fx(FX.tornado, pos, undefined, sized(width))
    sound(ctx.pawn.entity, SOUND.tornadoCast)
    // The wind travels with it, on a carrier the mod moves.
    const carrier = SOUND.tornadoLoop !== '' ? marker(pos) : undefined
    const stopWind = loopSound(carrier, SOUND.tornadoLoop)
    const hit = new Set<number>()
    const { player, team } = ctx
    let gone = 0
    addTicker((_now, dt) => {
      const step = speed * dt
      gone += step
      const next = add(pos, scale(dir, step))
      // Follow the street up and down; stop at a wall.
      const floor = floorAt(next, 96, 400)
      if (!floor || gone >= travel) {
        if (!floor) log(`[tornado] stopped after ${Math.round(gone)}u: no floor ahead of (${Math.round(pos.x)}, ${Math.round(pos.y)}, ${Math.round(pos.z)})`)
        twister?.remove()
        standIn?.remove()
        stopWind()
        carrier?.remove()
        return false
      }
      pos = floor
      standIn?.move(pos)
      carrier?.move(pos)
      for (const t of inRadius(team, pos, width)) {
        if (hit.has(t.entity)) continue
        hit.add(t.entity)
        lift(t.entity, liftSeconds)
        playIf(DOTA.tornadoChild, t.position, { parent: t.entity, seconds: liftSeconds })
        sound(t.entity, SOUND.tornadoTarget)
        after(liftSeconds, () => {
          hurt(player, t.entity, damage, 'Tornado')
          sound(t.entity, SOUND.tornadoLand)
        })
      }
      return true
    })
    return true
  },
}
