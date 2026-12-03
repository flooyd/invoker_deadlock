// Nature's Call (Force of Nature): treants rise at the crosshair and fight for
// you. Cast it on your own Sprout and each of its trees becomes a treant
// (up to five), as in Dota, where Force of Nature turns trees into treants.
// Dota's top level: 750 range, 375 area, 5 treants for 50 s, 30 s cooldown.
import { entityPosition } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { groundAt } from '../../../core/aim'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { add, flat, rotateFlat, scale, sub, yawOf } from '../../../core/math'
import { removeUnit, spawnUnit, unitOf } from '../../../mobs/ai'
import { kinds } from '../../../mobs/kinds'
import { dotaIcon } from '../../../hud/icons'
import { groundPoint, handOf } from '../../common'
import type { SimpleSpell } from '../../simple'
import { groves } from './sprout'

const range = 750
const radius = 375
const treants = 5
const maxFromTrees = 5
const lifetime = 50
const cast = dotaFx('particles/units/heroes/hero_furion/furion_force_of_nature_cast.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const rise = dotaFx('particles/units/heroes/hero_furion/furion_sprout.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')

export const natureSCall: SimpleSpell = {
  id: 'nature_s_call',
  name: "Nature's Call",
  short: `${treants} treants fight for you for ${lifetime}s (one per tree on a Sprout).`,
  cooldown: 30,
  color: '#58b84a',
  icon: dotaIcon('furion_force_of_nature'),
  anim: 'cast_ability_3',
  animSeconds: 0.7,
  cast(ctx) {
    const point = groundPoint(ctx, range)
    const owned = ctx.hero.state('treants', () => new Set<number>())
    // Trees of a standing Sprout near the point become treants.
    const spots: { x: number; y: number; z: number }[] = []
    const now = ctx.now
    for (const g of groves.get(ctx.player.slot) ?? []) {
      if (g.until <= now || Math.hypot(g.center.x - point.x, g.center.y - point.y) > radius + 150) continue
      for (const t of g.trees) {
        const e = t.entity()
        const stood = e !== undefined ? entityPosition(e)?.position : undefined
        const at = stood ? groundAt(stood) : undefined
        t.remove()
        if (at && spots.length < maxFromTrees) spots.push(at)
      }
    }
    if (spots.length === 0) {
      for (let i = 0; i < treants; i++) spots.push(groundAt(add(point, scale(rotateFlat({ x: 1, y: 0, z: 0 }, (i * 360) / treants + 30), 110))))
    }
    play(cast, handOf(ctx), { points: { 1: point, 2: { x: radius, y: 0, z: 0 } }, seconds: 2 })
    // Older treants go when the newest would pass five.
    const facing = flat(sub(point, ctx.pawn.position))
    let made = 0
    for (const at of spots) {
      const u = spawnUnit(kinds.treant, ctx.team, at, { owner: ctx.player, seconds: lifetime, yaw: yawOf(facing) })
      if (!u) continue
      made++
      owned.add(u.npc.entity)
      play(rise, at, { seconds: 2 })
    }
    for (const e of [...owned]) {
      if (!unitOf(e)) owned.delete(e)
    }
    while (owned.size > Math.max(made, treants)) {
      const oldest = owned.values().next().value as number
      owned.delete(oldest)
      const u = unitOf(oldest)
      if (u) removeUnit(u)
    }
    if (made === 0) return 'The treants could not rise here'
    sound(ctx.pawn.entity, dotaSound('Hero_Furion.TreantSpawn', 'Bookworm.AOEMagic.Root.Proc'))
    const roarer = unitOf([...owned][owned.size - 1])
    if (roarer) sound(roarer.npc.entity, dotaSound('Hero_Furion.TreantRoar', ''))
    return true
  },
}
