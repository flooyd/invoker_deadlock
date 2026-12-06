// Heavenly Jump: Zeus leaps 600 the way he aims, and as he takes off a shock
// strikes the nearest enemy within 1000 (heroes first): 100 damage, plus
// Static Field, and an 80% slow for 1.4 s.
//
// Dota's top level: no target, 600 leap forward, shock range 1000, 1 target
// (heroes first), 100 damage, 80% move and 100 attack speed slow for 1.4 s,
// 14 s cooldown (12 here), and 900 vision for 3 s. The attack speed slow and
// the vision have no counterpart: the slow is a movement slow only. The leap
// is carried by move() each tick in an arc, stopping at a wall, as Force
// Staff's push is (items/items.ts). The look is Dota's: the Heavenly Jump
// effects began as his Aghanim's Shard, so they are the zuus_shard_*
// particles: the launch and landing rings (CP2 their centre), the shock
// (zuus_shard, a rope from CP0 to CP1 on the unit) and zuus_shard_slow on the
// unit while it is slowed. Dota has no jump sound of its own beyond the
// taunt's leap (Taunt.Jump), and the shock plays ArcLightning.Target.
import { Layers, trace, type Vector } from 'modlock'

import { floorAt } from '../../../core/aim'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf } from '../../../core/dotafx'
import { addTicker, sound } from '../../../core/effects'
import { add, flat, flatDistance, scale } from '../../../core/math'
import { slow } from '../../../core/status'
import { inRadius, type Target } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { chest } from '../../common'
import type { SimpleSpell } from '../../simple'
import { zap } from '../static_field'

const leap = 600
const leapSeconds = 0.5
const height = 140
const shockRange = 1000
const damage = 100
const slowSeconds = 1.4
const slowFactor = 0.2
const shock = dotaFx('particles/units/heroes/hero_zuus/zuus_shard.vpcf', 'particles/abilities/gigawatt/gigawatt_lightning_ball_zap.vpcf')
const slowFx = dotaOnly('particles/units/heroes/hero_zuus/zuus_shard_slow.vpcf')
const launchRing = dotaOnly('particles/units/heroes/hero_zuus/zuus_shard_jump_launch_ring.vpcf')
const landRing = dotaOnly('particles/units/heroes/hero_zuus/zuus_shard_jump_landing_ring.vpcf')
const SOUND = {
  jump: dotaSound('Hero_Zuus.Taunt.Jump', 'Gigawatt.PowerSurge.Cast'),
  shock: dotaSound('Hero_Zuus.ArcLightning.Target', 'Gigawatt.PowerSurge.ChainMod.Victim.Impact'),
}

/** nearestFoe is the closest enemy within reach, heroes before anything else. */
function nearestFoe(team: number, from: Vector, reach: number): Target | undefined {
  let best: Target | undefined
  let bestScore = Infinity
  for (const t of inRadius(team, from, reach)) {
    const score = flatDistance(t.position, from) + (t.kind === 'hero' ? 0 : 10000)
    if (score < bestScore) {
      bestScore = score
      best = t
    }
  }
  return best
}

export const heavenlyJump: SimpleSpell = {
  id: 'heavenly_jump',
  name: 'Heavenly Jump',
  short: `Leap ${leap}u the way you aim, shocking the nearest enemy within ${shockRange}u (heroes first): ${damage} dmg and an ${Math.round((1 - slowFactor) * 100)}% slow for ${slowSeconds}s.`,
  cooldown: 12,
  color: '#9dff8a',
  icon: dotaIcon('zuus_heavenly_jump'),
  anim: 'taunt_jumper',
  animSeconds: 0.9,
  cast(ctx) {
    const { player, team } = ctx
    const from = ctx.pawn.position
    const self = ctx.pawn.entity
    const angles = ctx.pawn.eyeAngles
    const yaw = angles.yaw
    const dir = flat(ctx.aim(leap).dir)

    // The shock, as he takes off.
    const foe = nearestFoe(team, from, shockRange)
    if (foe) {
      play(shock, chest(ctx.pawn), { follow: { 1: foe.entity }, seconds: 1 })
      sound(foe.entity, SOUND.shock)
      zap(player, foe, damage, 'Heavenly Jump')
      slow(foe.entity, slowSeconds, slowFactor)
      playIf(slowFx, foe.position, { parent: foe.entity, seconds: slowSeconds })
    }

    // The leap: forward in an arc, carried each tick, stopping at a wall.
    playIf(launchRing, from, { points: { 2: from }, seconds: 2 })
    sound(self, SOUND.jump)
    const start = ctx.now
    let ground = from
    addTicker((t) => {
      const k = Math.min(1, (t - start) / leapSeconds)
      const want = add(from, scale(dir, leap * k))
      const up = { x: 0, y: 0, z: 50 }
      const wall = trace({ start: add(ground, up), end: add(want, up), layers: Layers.solid, exclude: Layers.npc | Layers.player, ignore: [self] })
      const done = wall !== undefined || k >= 1
      if (!wall) ground = floorAt(add(want, { x: 0, y: 0, z: 60 }), 0, 300) ?? { ...want, z: ground.z }
      const lift = done ? 0 : 4 * height * k * (1 - k)
      player.move({ ...ground, z: ground.z + lift }, { pitch: 0, yaw, roll: 0 })
      if (!done) return true
      playIf(landRing, ground, { points: { 2: ground }, seconds: 2 })
      return false
    })
    return true
  },
}
