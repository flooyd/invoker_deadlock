// Earth Spike: Lion drives a line of rock spikes along the ground where he
// aims. Every enemy the spikes reach is flung into the air; when it lands it
// takes 300 and stays stunned for 2.2 s.
//
// Dota's top level: 650 cast range plus the spikes' run (about 825 in all),
// 125 wide, 1600 a second, 0.5 s in the air, 11 s cooldown; a little longer
// here. The look is Dota's: lion_spell_impale runs by itself (CP1 = its
// velocity), so the server runs the same straight line for the hits and
// removes it where the line ends; lion_spell_impale_hit_spikes bursts under
// each unit (CP1, CP2 its crack), with Impale, ImpaleHitTarget and
// ImpaleTargetLand.
import { after } from 'modlock'

import { floorAt } from '../../../core/aim'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf } from '../../../core/dotafx'
import { addTicker, sound } from '../../../core/effects'
import { add, flat, scale } from '../../../core/math'
import { lift, stun } from '../../../core/status'
import { findTarget, nearSegment } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const length = 950
const width = 140
const speed = 1600
const damage = 300
const air = 0.5
const stunSeconds = 2.2
const spikes = dotaFx('particles/units/heroes/hero_lion/lion_spell_impale.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const burst = dotaOnly('particles/units/heroes/hero_lion/lion_spell_impale_hit_spikes.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Lion.Impale', 'Abrams.Melee.Swing'),
  hit: dotaSound('Hero_Lion.ImpaleHitTarget', ''),
  land: dotaSound('Hero_Lion.ImpaleTargetLand', 'Damage.Send.Crit'),
}

export const earthSpike: SimpleSpell = {
  id: 'earth_spike',
  name: 'Earth Spike',
  short: `Spikes along the ground for ${length}u: each enemy is flung up, then takes ${damage} and a ${stunSeconds}s stun.`,
  cooldown: 11,
  color: '#c2583a',
  icon: dotaIcon('lion_impale'),
  anim: 'impale_anim',
  animSeconds: 0.6,
  cast(ctx) {
    const dir = flat(ctx.aim(length).dir)
    const start = floorAt(add(ctx.pawn.position, scale(dir, 60)), 120, 300) ?? ctx.pawn.position
    const velocity = scale(dir, speed)
    const shown = play(spikes, start, { points: { 1: velocity } })
    sound(ctx.pawn.entity, SOUND.cast)
    const { player, team } = ctx
    const hit = new Set<number>()
    const t0 = ctx.now
    let last = start
    addTicker((now) => {
      const run = Math.min(length, (now - t0) * speed)
      const here = add(start, scale(dir, run))
      for (const t of nearSegment(team, last, here, width)) {
        if (hit.has(t.entity)) continue
        hit.add(t.entity)
        playIf(burst, t.position, { points: { 1: t.position, 2: t.position }, seconds: 2 })
        sound(t.entity, SOUND.hit)
        lift(t.entity, air)
        after(air, () => {
          if (!findTarget(team, t.entity)) return
          hurt(player, t.entity, damage, 'Earth Spike')
          stun(t.entity, stunSeconds)
          sound(t.entity, SOUND.land)
        })
      }
      last = here
      if (run < length) return true
      shown.remove()
      return false
    })
    return true
  },
}
