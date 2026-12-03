// Cold Snap (QQQ): freeze the enemy under your crosshair. For the duration,
// every time it takes damage (your attacks, your allies, anything) it is
// stunned again briefly and takes extra damage, at most once per interval.
// The procs are handled in index.ts's damaged(), since they react to hits.
//
// Dota's own effect (invoker_cold_snap) plays on the target at the cast and
// at every freeze: control point 1 is where the hit came from, which the
// frost flies away from. The lingering frost is Kelvin's (Dota's is a
// material overlay on the unit, which the mod can't apply).
import type { Vector } from 'modlock'

import { play } from '../../../core/dotafx'
import { fx, sized, sound } from '../../../core/effects'
import { stun } from '../../../core/status'
import { alongRay, findTarget } from '../../../core/targeting'
import { hurt } from '../../spell'
import type { InvokerSpell } from '../context'
import { DOTA, FX, SOUND } from '../fx'
import { dotaIcon } from '../../../hud/icons'

const range = 1600
export const coldSnapDuration = 4.5
export const coldSnapInterval = 0.8
export const coldSnapStun = 0.45
export const coldSnapDamage = 45

/** snapFx is the freeze on a unit, hit from `from`: at the cast and at each proc. */
export function snapFx(entity: number, position: Vector, from: Vector): void {
  const chest = { ...position, z: position.z + 50 }
  if (DOTA.coldSnap) play(DOTA.coldSnap, chest, { parent: entity, points: { 1: { ...from, z: from.z + 50 } }, seconds: 2 })
  else fx(FX.coldCast, position, 2, sized(140))
}

export const coldSnap: InvokerSpell = {
  id: 'cold_snap',
  icon: dotaIcon('invoker_cold_snap'),
  name: 'Cold Snap',
  short: `Aimed. ${coldSnapDuration}s: each hit it takes stuns ${coldSnapStun}s +${coldSnapDamage} dmg.`,
  cooldown: 16,
  anim: 'cold_snap',
  animSeconds: 0.6,
  color: '#7fd8ff',
  cast(ctx) {
    // The crosshair's own trace first, then a forgiving 7-degree cone.
    const a = ctx.aim(range)
    const target =
      findTarget(ctx.team, a.entity) ?? alongRay(ctx.team, a.origin, a.dir, range, 7)
    if (!target) return 'No enemy under the crosshair'
    const now = ctx.now
    const old = ctx.state.coldSnapped.get(target.entity)
    old?.debuff?.remove()
    ctx.state.coldSnapped.set(target.entity, {
      until: now + coldSnapDuration,
      nextProc: now + coldSnapInterval,
      // No timer: Invoker's frame removes it when the snap ends (removing twice logs an error).
      debuff: fx(FX.coldDebuff, target.position, undefined, { parent: target.entity }),
    })
    snapFx(target.entity, target.position, ctx.pawn.position)
    sound(ctx.pawn.entity, SOUND.coldCast)
    sound(target.entity, SOUND.coldSnap)
    stun(target.entity, coldSnapStun)
    hurt(ctx.player, target.entity, coldSnapDamage, 'Cold Snap')
    return true
  },
}
