// Arc Lightning: Zeus hurls lightning at the enemy under the crosshair, and it
// leaps on to the nearest enemy it hasn't struck yet, again and again: 180 to
// each, plus Static Field.
//
// Dota's top level: unit target, 800 range, 0.2 s cast point, 180 damage,
// 450 jump radius, 11 jumps, 0.25 s between jumps, 1.6 s cooldown (100
// mana). There is no mana here, so the cooldown is 2.5 s. Creeps, mobs and
// the game's troopers carry the chain like Dota's creeps do. The look is
// Dota's zuus_arc_lightning (a rope from CP0 to CP1; its impact locks to the
// model on CP1, so CP1 follows the unit), from his hand to the first target
// and from each target to the next, with ArcLightning.Cast on Zeus and
// ArcLightning.Target on each unit.
import { after } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { flatDistance } from '../../../core/math'
import { findTarget, inRadius, type Target } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { chest, handOf, pickTarget } from '../../common'
import type { SimpleSpell } from '../../simple'
import { zap } from '../static_field'

const range = 800
const damage = 180
const radius = 450
const jumps = 11
const jumpDelay = 0.25
const arc = dotaFx('particles/units/heroes/hero_zuus/zuus_arc_lightning.vpcf', 'particles/abilities/gigawatt/gigawatt_lightning_ball_zap.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Zuus.ArcLightning.Cast', 'Gigawatt.PowerSurge.Cast'),
  target: dotaSound('Hero_Zuus.ArcLightning.Target', ''),
}

export const arcLightning: SimpleSpell = {
  id: 'arc_lightning',
  name: 'Arc Lightning',
  short: `Lightning on the enemy at the crosshair (${range}u) that leaps ${jumps} times within ${radius}u: ${damage} each.`,
  cooldown: 2.5,
  color: '#7fd3ff',
  icon: dotaIcon('zuus_arc_lightning'),
  anim: 'zuus_cast',
  animSeconds: 0.6,
  cast(ctx) {
    const first = pickTarget(ctx, range, 12)
    if (!first) return 'No enemy for Arc Lightning'
    const { player, team } = ctx
    sound(ctx.pawn.entity, SOUND.cast)
    const struck = new Set<number>()
    const strike = (t: Target, from: import('modlock').Vector, left: number) => {
      struck.add(t.entity)
      play(arc, from, { follow: { 1: t.entity }, seconds: 1 })
      sound(t.entity, SOUND.target)
      zap(player, t, damage, 'Arc Lightning')
      if (left <= 0) return
      after(jumpDelay, () => {
        // The chain leaps from where the unit is now, dead or alive.
        const here = findTarget(team, t.entity)?.position ?? t.position
        let next: Target | undefined
        let best = Infinity
        for (const c of inRadius(team, here, radius)) {
          if (struck.has(c.entity)) continue
          const d = flatDistance(c.position, here)
          if (d < best) {
            best = d
            next = c
          }
        }
        if (next) strike(next, chest({ position: here }), left - 1)
      })
    }
    strike(first, handOf(ctx), jumps)
    return true
  },
}
