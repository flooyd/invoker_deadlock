// Chaos Meteor (EEW): a burning meteor crashes down on the crosshair point,
// then rolls on in the direction you aimed, setting what it touches on fire.
//
// Damage comes from three sources, each named in the damage tally (/dmg):
//   impact - everything within `radius` of the landing point, once
//   roll   - everything within `radius` of the rolling meteor, every rollTick
//   burn   - everything the meteor touched keeps burning for burnSeconds
//            after its last touch, as in Dota (every burnTick)
//
// The look is Dota's own. invoker_chaos_meteor_fly is the fall: it flies
// Dota's meteor model from control point 0 to 1 in the seconds in point 2's
// x. invoker_chaos_meteor is the roll: it starts at the landing point with
// the landing blast, moves by its own velocity (point 1) hugging the ground,
// trails fire, and crumbles when removed. The mod runs the same path on the
// server for the hits and removes the particle where its own stops.
//
// Without Dota's particles it is a Deadlock boulder tinted molten orange,
// spun as it rolls, with Infernus's napalm flames riding on it and patches
// of his ground fire (for show) behind it.
import { log, type Vector, type WorldObject } from 'modlock'

import { floorAt, groundAt } from '../../../core/aim'
import { Marks, play, type Played } from '../../../core/dotafx'
import { loopSound } from '../../../core/dotasound'
import { addTicker, fx, marker, model, sized, sound, soundAtPoint } from '../../../core/effects'
import { add, flat, lerp, scale, yawOf } from '../../../core/math'
import { findTarget, inRadius, type Target } from '../../../core/targeting'
import { hurt } from '../../spell'
import type { InvokerSpell } from '../context'
import { DOTA, FX, SOUND } from '../fx'
import { dotaIcon } from '../../../hud/icons'

const range = 1600
const fallSeconds = 0.9
const rollSpeed = 380
const rollDistance = 1400
const radius = 230
const impactDamage = 140
const rollTick = 0.25
const rollDamage = 22
/** A unit the meteor touched burns this long after the last touch. */
const burnSeconds = 3
const burnTick = 0.5
const burnDamage = 15

// The Deadlock stand-in's shape.
/** rockScale sizes boulder_03 (about 110 units across at 1) to a ~85 unit meteor. */
const rockScale = 0.75
/** rockRadius is how far the rock's origin rides above the street. */
const rockRadius = 45
/** fireEvery drops a patch of ground fire this often along the path, in units. */
const fireEvery = 110
/** molten tints the rock orange-red (0xRRGGBBAA). */
const molten = 0xff7a2eff

export const chaosMeteor: InvokerSpell = {
  id: 'chaos_meteor',
  icon: dotaIcon('invoker_chaos_meteor'),
  name: 'Chaos Meteor',
  short: `Falls on the crosshair (${impactDamage}), rolls ${rollDistance}u (${rollDamage}/${rollTick}s); what it touches burns ${burnSeconds}s (${burnDamage}/${burnTick}s).`,
  cooldown: 26,
  anim: 'chaos_meteor',
  animSeconds: 0.7,
  color: '#ff5a1f',
  cast(ctx) {
    const a = ctx.aim(range)
    const land = groundAt(a.point)
    const dir = flat(a.dir)
    const yaw = yawOf(dir)
    // Start high and behind the landing point, so it streaks in at an angle.
    const sky = add(add(land, scale(dir, -450)), { x: 0, y: 0, z: 800 })
    const flyFx = DOTA.meteorFly
    const rollFx = DOTA.meteor
    const dota = flyFx !== undefined && rollFx !== undefined
    if (flyFx && dota) {
      play(flyFx, sky, { points: { 1: land, 2: { x: fallSeconds, y: 0, z: 0 } }, seconds: fallSeconds + 0.2 })
    }
    const rock = dota ? undefined : model({ resource: FX.meteorRock, position: sky, facing: { pitch: 0, yaw, roll: 0 }, scale: rockScale, color: molten })
    const rockEntity = rock?.entity()
    const flames: WorldObject | undefined =
      rockEntity !== undefined ? fx(FX.meteorFlames, sky, undefined, { parent: rockEntity }) : undefined
    sound(ctx.pawn.entity, SOUND.meteorCast)

    const { player, team } = ctx
    const start = ctx.now
    let pos: Vector = sky
    let landed = false
    let rolling = false
    let rolled = 0
    let spin = 0
    let nextRoll = 0
    let nextFire = 0
    let nextBurn = 0
    let meteor: Played | undefined
    let rumble: WorldObject | undefined
    let stopRumble = () => {}
    const burning = new Marks(DOTA.meteorBurn ?? FX.meteorFlames, 40)
    const ignite = (e: Target, now: number) => {
      if (burning.mark(e.entity, e.position, now + burnSeconds)) sound(e.entity, SOUND.meteorBurn)
    }

    const finish = (at: Vector) => {
      rolling = false
      meteor?.remove() // its end cap crumbles it
      flames?.remove()
      rock?.remove()
      if (!meteor) fx(FX.meteorImpact, at, 3, sized(radius * 0.7))
      stopRumble()
      rumble?.remove()
      soundAtPoint(at, SOUND.meteorDestroy)
    }

    addTicker((now, dt) => {
      if (!landed) {
        const t = Math.min((now - start) / fallSeconds, 1)
        pos = lerp(sky, { ...land, z: land.z + rockRadius }, t * t)
        spin += 540 * dt
        rock?.move(pos, { pitch: spin, yaw, roll: 0 })
        if (t < 1) return true
        landed = true
        rolling = true
        pos = land
        if (rollFx && dota) meteor = play(rollFx, land, { points: { 1: scale(dir, rollSpeed) } })
        else fx(FX.meteorImpactBig, land, 3, sized(radius))
        soundAtPoint(land, SOUND.meteorImpact)
        // The rumble rolls with it, on a carrier the mod moves.
        rumble = SOUND.meteorLoop !== '' ? marker(land) : undefined
        stopRumble = loopSound(rumble, SOUND.meteorLoop)
        for (const e of inRadius(team, land, radius)) {
          hurt(player, e.entity, impactDamage, 'Chaos Meteor impact')
          ignite(e, now)
        }
        nextRoll = now + rollTick
        nextBurn = now + burnTick
        return true
      }
      if (rolling) {
        const stepLen = rollSpeed * dt
        const next = floorAt(add(pos, scale(dir, stepLen)), 80, 300)
        if (!next || rolled + stepLen >= rollDistance) {
          if (!next) log(`[chaos meteor] stopped after ${Math.round(rolled)}u: no floor ahead of (${Math.round(pos.x)}, ${Math.round(pos.y)}, ${Math.round(pos.z)})`)
          finish(pos)
        } else {
          rolled += stepLen
          pos = next
          rumble?.move(pos)
          // The stand-in rolls: turn about the axis across the path, one radian per radius travelled.
          spin += (stepLen / rockRadius) * (180 / Math.PI)
          rock?.move({ ...pos, z: pos.z + rockRadius }, { pitch: spin, yaw, roll: 0 })
          if (!meteor && rolled >= nextFire) {
            nextFire = rolled + fireEvery
            fx(FX.meteorGroundFire, pos, burnSeconds, sized(radius * 0.5))
          }
          if (now >= nextRoll) {
            nextRoll = now + rollTick
            for (const e of inRadius(team, pos, radius)) {
              hurt(player, e.entity, rollDamage, 'Chaos Meteor roll')
              ignite(e, now)
            }
          }
        }
      }
      // What it touched burns on, until the last fire goes out.
      if (now >= nextBurn) {
        nextBurn = now + burnTick
        burning.sweep(now)
        for (const entity of burning.entities()) {
          if (findTarget(team, entity)) hurt(player, entity, burnDamage, 'Chaos Meteor burn')
          else burning.drop(entity)
        }
      }
      return rolling || burning.size > 0
    })
    return true
  },
}
