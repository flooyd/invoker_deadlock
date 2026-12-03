// Ice Wall (QQE): a low wall of ice rises across your aim, a little in front
// of you. Enemies inside it are heavily slowed and take frost damage.
//
// Dota's own wall is two particles that run from control point 0 to 1, the
// wall's ends: the frost and ice on the ground (invoker_ice_wall) and the
// spikes (invoker_ice_wall_b, Dota's ice shard model). Enemies in it wear
// Dota's frost (invoker_ice_wall_debuff).
//
// Without them the wall is chunks of Invoker's ice spike model (337 units
// tall at scale 1, so ~0.2 makes waist-high chunks), packed close, tilted
// and sunk into the street at random. Non-solid either way.
import { groundAt } from '../../../core/aim'
import { Marks, play, playIf } from '../../../core/dotafx'
import { addTicker, model, sound } from '../../../core/effects'
import { add, flat, rotateFlat, scale, yawOf } from '../../../core/math'
import { slow } from '../../../core/status'
import { nearSegment } from '../../../core/targeting'
import { hurt } from '../../spell'
import type { InvokerSpell } from '../context'
import { DOTA, FX, SOUND } from '../fx'
import { dotaIcon } from '../../../hud/icons'

const duration = 7
const ahead = 240
const halfLength = 420
const chunks = 26
const width = 110
const slowFactor = 0.35
const tickSeconds = 0.5
const tickDamage = 18
/** slowSeconds outlasts a tick, so the slow and its frost hold between ticks. */
const slowSeconds = tickSeconds + 0.4

/** spikeScale sizes the stand-in's chunks; /iscale scales it with the hero. */
export const spikeScale = { value: 0.2 }

/** jitter is a repeatable pseudo-random number in [-1, 1] for chunk i and salt. */
function jitter(i: number, salt: number): number {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453
  return (x - Math.floor(x)) * 2 - 1
}

export const iceWall: InvokerSpell = {
  id: 'ice_wall',
  icon: dotaIcon('invoker_ice_wall'),
  name: 'Ice Wall',
  short: `Wall across your aim for ${duration}s: enemies in it are slowed ${Math.round((1 - slowFactor) * 100)}%.`,
  cooldown: 20,
  anim: 'ice_wall',
  animSeconds: 0.6,
  color: '#a8ecff',
  cast(ctx) {
    const forward = flat(ctx.aim(800).dir)
    const across = rotateFlat(forward, 90)
    const center = add(ctx.pawn.position, scale(forward, ahead))
    const a = groundAt(add(center, scale(across, -halfLength)))
    const b = groundAt(add(center, scale(across, halfLength)))
    if (DOTA.iceWall) {
      play(DOTA.iceWall, a, { points: { 1: b }, seconds: duration })
      playIf(DOTA.iceWallSpikes, a, { points: { 1: b }, seconds: duration })
    } else {
      const seed = Math.floor(ctx.now * 10)
      for (let i = 0; i < chunks; i++) {
        const t = (i + 0.5) / chunks
        const sideways = jitter(i, seed) * 22
        const spot = groundAt({
          x: a.x + (b.x - a.x) * t + forward.x * sideways,
          y: a.y + (b.y - a.y) * t + forward.y * sideways,
          z: Math.max(a.z, b.z) + 60,
        })
        const s = spikeScale.value * (0.75 + 0.5 * Math.abs(jitter(i, seed + 1)))
        model(
          {
            resource: FX.iceSpike,
            // Sink each chunk a quarter of its height so the wall sits low.
            position: { ...spot, z: spot.z - 337 * s * 0.25 },
            facing: {
              pitch: jitter(i, seed + 2) * 22,
              yaw: yawOf(forward) + jitter(i, seed + 3) * 180,
              roll: jitter(i, seed + 4) * 22,
            },
            scale: s,
          },
          duration,
        )
      }
    }
    sound(ctx.pawn.entity, SOUND.wall)
    const { player, team } = ctx
    const end = ctx.now + duration
    const frosted = new Marks(DOTA.iceWallDebuff)
    let next = 0
    addTicker((now) => {
      if (now >= end) {
        frosted.clear()
        return false
      }
      if (now < next) return true
      next = now + tickSeconds
      for (const e of nearSegment(team, a, b, width)) {
        slow(e.entity, slowSeconds, slowFactor)
        hurt(player, e.entity, tickDamage, 'Ice Wall')
        // The crack of ice as it catches someone new.
        if (frosted.mark(e.entity, e.position, now + slowSeconds)) sound(e.entity, SOUND.wallSlow)
      }
      frosted.sweep(now)
      return true
    })
    return true
  },
}
