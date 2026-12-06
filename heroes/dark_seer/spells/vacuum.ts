// Vacuum: Dark Seer opens a vacuum at the crosshair. Every enemy within 550
// of it is sucked to its center over 0.6 s, helpless while it flies, and
// takes 250 when it lands there.
//
// Dota's top level: 600 cast range, 550 radius, 0.6 s pull (the units are
// disabled while pulled), 250 magical damage at the end, 0.4 s cast point,
// 26 s cooldown (20 here, a shooter's pace). The pull moves the mod's mobs
// and heroes (placeAt each frame, kept on the floor) to the center, each
// stopping a step short of it so they don't stack in one point; the game's
// troopers and neutrals can't be moved by the mod, so they are only stunned
// where they stand. Trees aren't in Deadlock. The look is Dota's
// dark_seer_vacuum at the point (CP1.x the radius), with Hero_Dark_Seer.Vacuum.
import { after, type Vector } from 'modlock'

import { floorAt } from '../../../core/aim'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { addTicker, soundAtPoint } from '../../../core/effects'
import { add, flatDistance, lerp, scale, sub } from '../../../core/math'
import { stun } from '../../../core/status'
import { findTarget, inRadius, type Target } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { groundPoint, placeAt } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const range = 600
const radius = 550
const pullSeconds = 0.6
const damage = 250
const castPoint = 0.4
/** heart is how far from the center the pulled stop, so they don't stand inside each other. */
const heart = 60
const vacuumFx = dotaFx('particles/units/heroes/hero_dark_seer/dark_seer_vacuum.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const SOUND = {
  vacuum: dotaSound('Hero_Dark_Seer.Vacuum', 'Damage.Send.Crit'),
}

interface Caught {
  readonly t: Target
  readonly from: Vector
  readonly to: Vector
}

export const vacuum: SimpleSpell = {
  id: 'vacuum',
  name: 'Vacuum',
  short: `Suck every enemy within ${radius}u of the crosshair to its center over ${pullSeconds}s: ${damage} dmg when they land.`,
  cooldown: 20,
  color: '#7fd3ff',
  icon: dotaIcon('dark_seer_vacuum'),
  anim: 'vacuum_anim',
  animSeconds: 0.7,
  cast(ctx) {
    const { player, team, pawn } = ctx
    const center = groundPoint(ctx, range)
    after(castPoint, () => {
      const me = player.pawn()
      if (!me || me.entity !== pawn.entity || me.health <= 0) return
      play(vacuumFx, center, { points: { 1: { x: radius, y: radius, z: radius } }, seconds: 2 })
      soundAtPoint(center, SOUND.vacuum, 3)
      const caught: Caught[] = inRadius(team, center, radius).map((t) => {
        const d = flatDistance(t.position, center)
        const end = d <= heart ? t.position : add(center, scale(sub({ ...t.position, z: center.z }, center), heart / d))
        return { t, from: t.position, to: end }
      })
      for (const c of caught) stun(c.t.entity, pullSeconds)
      let t0: number | undefined
      addTicker((now) => {
        t0 ??= now
        const k = Math.min(1, (now - t0) / pullSeconds)
        // Slow at first, fast at the end, as a vacuum draws.
        const eased = k * k
        for (const c of caught) {
          if (c.t.kind === 'npc') continue
          const p = lerp(c.from, c.to, eased)
          placeAt(c.t.entity, floorAt(p, 120, 400) ?? p)
        }
        if (k < 1) return true
        for (const c of caught) if (findTarget(team, c.t.entity)) hurt(player, c.t.entity, damage, 'Vacuum')
        return false
      })
    })
    return true
  },
}
