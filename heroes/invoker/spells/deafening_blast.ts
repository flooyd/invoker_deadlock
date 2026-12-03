// Deafening Blast (QWE): a sonic wave rolls out along your aim. Everything
// it passes takes damage, is thrown back and can't attack for a moment.
//
// As in Dota it is a travelling wave, not an instant cone: it widens from
// startRadius to endRadius over its run and hits each enemy once as it
// reaches them. Dota's own wave (invoker_deafening_blast) flies itself by
// the velocity in control point 1; the mod runs the same path for the hits.
// Dota's debuffs ride whoever it hit: the dust of the knockback and the
// disarm sign overhead.
import { pushEntity } from 'modlock'

import { play, playIf } from '../../../core/dotafx'
import { addTicker, fx, sized, sound } from '../../../core/effects'
import { add, flat, scale } from '../../../core/math'
import { disarm, push } from '../../../core/status'
import { nearSegment } from '../../../core/targeting'
import { hurt } from '../../spell'
import type { InvokerSpell } from '../context'
import { DOTA, FX, SOUND } from '../fx'
import { dotaIcon } from '../../../hud/icons'

const range = 1000
const speed = 1100
const startRadius = 175
const endRadius = 225
const damage = 180
const knockSpeed = 950
const knockSeconds = 0.45
const disarmSeconds = 2.5
/** overhead is where the disarm sign floats above a unit's feet. */
const overhead = 110

export const deafeningBlast: InvokerSpell = {
  id: 'deafening_blast',
  icon: dotaIcon('invoker_deafening_blast'),
  name: 'Deafening Blast',
  short: `Wave along your aim (${range}u): ${damage} dmg, knockback, disarm ${disarmSeconds}s.`,
  cooldown: 22,
  anim: 'deafening_blast',
  animSeconds: 0.6,
  color: '#e6f3ff',
  cast(ctx) {
    const dir = flat(ctx.aim(range).dir)
    const origin = ctx.pawn.position
    const wave = DOTA.blast ? play(DOTA.blast, origin, { points: { 1: scale(dir, speed) } }) : undefined
    if (!wave) {
      // Priest's cone scales its model by control point 2: x length, y half-width.
      const yaw = (Math.atan2(dir.y, dir.x) * 180) / Math.PI
      fx(FX.blastCone, { ...origin, z: origin.z + 50 }, 2, { facing: { pitch: 0, yaw, roll: 0 }, ...sized(range, 2, endRadius) })
    }
    sound(ctx.pawn.entity, SOUND.blast)
    const { player, team } = ctx
    const hit = new Set<number>()
    let pos = origin
    let gone = 0
    addTicker((_now, dt) => {
      const step = Math.min(speed * dt, range - gone)
      const next = add(pos, scale(dir, step))
      const reach = startRadius + ((endRadius - startRadius) * gone) / range
      for (const t of nearSegment(team, pos, next, reach)) {
        if (hit.has(t.entity)) continue
        hit.add(t.entity)
        hurt(player, t.entity, damage, 'Deafening Blast')
        disarm(t.entity, disarmSeconds)
        // Thrown along the wave.
        if (t.kind === 'mob') push(t.entity, scale(dir, knockSpeed), knockSeconds)
        else pushEntity(t.entity, { ...scale(dir, knockSpeed), z: 280 })
        if (DOTA.blastKnock) play(DOTA.blastKnock, t.position, { parent: t.entity, seconds: knockSeconds + 0.4 })
        else fx(FX.blastHit, { ...t.position, z: t.position.z + 50 }, 1.5)
        playIf(DOTA.blastDisarm, { ...t.position, z: t.position.z + overhead }, { parent: t.entity, seconds: disarmSeconds })
      }
      gone += step
      pos = next
      if (gone < range) return true
      wave?.remove()
      return false
    })
    return true
  },
}
