// Ice Blast: Ancient Apparition sends a tracer flying along his aim. Press the
// key again to release: the tracer marks the spot, and a ball of hail flies
// from him to it and bursts. The longer the tracer flew, the wider the burst
// (Dota's 300, +50 per second, up to 1000 after 14 s, when a tracer still
// flying releases by itself). Every enemy the ball touches on the way
// or the burst catches is Frostbitten for 12 s: 36 damage a second, and one
// that drops below 14% health shatters, as in Dota. The burst also deals
// 400. (Dota's Frostbite also stops healing; the mobs don't heal.)
//
// The tracer (ice_blast_initial) and the ball (ice_blast_final) fly
// themselves, like Invoker's Tornado: CP0 is the start, CP1 the velocity, and
// the particle writes its own position into CP3, which its sphere, glow and
// grid lock to. So they get CP1 once and are never moved; the server runs
// the same straight line for the hits. (Pinning CP3 to a marker at the hand,
// and moving CP0 each frame, left the visible tracer behind at the start.)
// The ball also reads CP5.x, its flight time.
import type { Vector } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, hasDotaFx, play, type Played } from '../../../core/dotafx'
import { addTicker, sound } from '../../../core/effects'
import { add, distance, flat, scale, sub } from '../../../core/math'
import { findTarget, inRadius } from '../../../core/targeting'
import { groundAt } from '../../../core/aim'
import { dotaIcon } from '../../../hud/icons'

import { handOf, vitals } from '../../common'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell, SimpleSpellContext } from '../../simple'
import { iceAmp } from './ice_vortex'

const cooldown = 40
const tracerSpeed = 1500
const baseRadius = 300
const ballSpeed = 1500
const pathRadius = 300
const growPerSecond = 50
const maxRadius = 1000
/** tracerSeconds is how long the tracer flies before releasing by itself: when the burst stops growing. */
const tracerSeconds = (maxRadius - baseRadius) / growPerSecond
const damage = 400
const frostSeconds = 12
const frostPerSecond = 36
const shatterBelow = 0.14
const A = 'particles/units/heroes/hero_ancient_apparition/'
const tracerFx = dotaFx(`${A}ancient_apparition_ice_blast_initial.vpcf`, 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const ballFx = dotaFx(`${A}ancient_apparition_ice_blast_final.vpcf`, 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const markFx = dotaFx(`${A}ancient_apparition_ice_blast_marker.vpcf`, 'particles/abilities/kelvin/kelvin_ice_grenade_slow.vpcf')
const burstFx = dotaFx(`${A}ancient_apparition_ice_blast_explode.vpcf`, 'particles/abilities/heavy_barrage_explode.vpcf')
const frostFx = dotaFx(`${A}ancient_apparition_ice_blast_debuff.vpcf`, 'particles/abilities/kelvin/kelvin_ice_grenade_slow.vpcf')
const shatterFx = dotaFx(`${A}ancient_apparition_ice_blast_death.vpcf`, 'particles/abilities/kelvin/ice_beam_dmg.vpcf')
/** flies: the Dota tracer and ball fly themselves; their Deadlock stand-ins are moved each frame. */
const tracerFlies = hasDotaFx(`${A}ancient_apparition_ice_blast_initial.vpcf`)
const ballFlies = hasDotaFx(`${A}ancient_apparition_ice_blast_final.vpcf`)

interface Tracer {
  from: Vector
  dir: Vector
  start: number
  at: Vector
  fx: Played
}

interface Frost {
  until: number
  next: number
  fx: Played
}

interface Blast {
  tracer: Tracer | undefined
  frost: Map<number, Frost>
}

function blastOf(hero: HeroRuntime): Blast {
  return hero.state<Blast>('ice_blast', () => ({ tracer: undefined, frost: new Map() }))
}

/** frostbite marks an enemy Frostbitten (or renews it). */
function frostbite(hero: HeroRuntime, entity: number, position: Vector, now: number): void {
  const f = blastOf(hero).frost.get(entity)
  if (f) {
    f.until = now + frostSeconds
    return
  }
  blastOf(hero).frost.set(entity, { until: now + frostSeconds, next: now + 1, fx: play(frostFx, position, { parent: entity }) })
}

function release(ctx: SimpleSpellContext, tr: Tracer): void {
  const { player, team, hero } = ctx
  const flown = Math.min(tracerSeconds, ctx.now - tr.start)
  const radius = Math.min(maxRadius, baseRadius + growPerSecond * flown)
  const target = groundAt(tr.at)
  tr.fx.remove()
  blastOf(hero).tracer = undefined
  hero.startCooldown('ice_blast', cooldown)
  const mark = play(markFx, target, { points: { 1: { x: radius, y: 0, z: 0 } } })
  const from = handOf(ctx)
  const flight = Math.max(0.2, distance(from, target) / ballSpeed)
  const ball = play(ballFx, from, { points: { 1: scale(flat(sub(target, from)), ballSpeed), 5: { x: flight, y: 0, z: 0 } } })
  sound(ctx.pawn.entity, dotaSound('Hero_Ancient_Apparition.IceBlastRelease.Cast', 'Kelvin.IceGrenade.Cast', 'ult'))
  let t = 0
  addTicker((now, dt) => {
    t += dt
    const pos = add(from, scale(sub(target, from), Math.min(1, t / flight)))
    if (!ballFlies) ball.move(pos)
    // Whatever the ball touches on its way is Frostbitten.
    for (const e of inRadius(team, pos, pathRadius)) frostbite(hero, e.entity, e.position, now)
    if (t < flight) return true
    ball.remove()
    mark.remove()
    play(burstFx, target, { points: { 3: target }, seconds: 3 })
    for (const e of inRadius(team, target, radius)) {
      hurt(player, e.entity, damage * iceAmp(hero, e.position, now), 'Ice Blast')
      frostbite(hero, e.entity, e.position, now)
    }
    const pawn = player.pawn()
    if (pawn) sound(pawn.entity, dotaSound('Hero_Ancient_Apparition.IceBlast.Target', 'Kelvin.IceGrenade.Explode', 'ult'))
    return false
  })
}

export const iceBlast: SimpleSpell = {
  id: 'ice_blast',
  name: 'Ice Blast',
  short: `Send a tracer along your aim; press again to blast where it is (wider the further it flew). ${damage} + Frostbite; below ${shatterBelow * 100}% health they shatter.`,
  cooldown,
  manualCooldown: true,
  color: '#d8f4ff',
  icon: dotaIcon('ancient_apparition_ice_blast'),
  recast: (ctx) => blastOf(ctx.hero).tracer !== undefined,
  cast(ctx) {
    const b = blastOf(ctx.hero)
    if (b.tracer) {
      ctx.playAnim('aa_iceblast_anim', 0.6)
      release(ctx, b.tracer)
      return true
    }
    const from = handOf(ctx)
    const dir = flat(ctx.aim(500).dir)
    const fx = play(tracerFx, from, { points: { 1: scale(dir, tracerSpeed) } })
    b.tracer = { from, dir, start: ctx.now, at: from, fx }
    ctx.playAnim('aa_iceblast_anim', 0.6)
    sound(ctx.pawn.entity, dotaSound('Hero_Ancient_Apparition.IceBlast.Tracker', 'Mods.Tech.IceBlast.Cast'))
    return true
  },
  frame(ctx) {
    const b = blastOf(ctx.hero)
    const tr = b.tracer
    if (tr) {
      const flown = Math.min(tracerSeconds, ctx.now - tr.start)
      tr.at = add(tr.from, scale(tr.dir, tracerSpeed * flown))
      if (!tracerFlies) tr.fx.move(tr.at)
      ctx.hero.note('ice_blast', `release ${Math.round(Math.min(maxRadius, baseRadius + growPerSecond * flown))}`)
      // A tracer left flying lands by itself at the end of its run.
      if (ctx.now - tr.start >= tracerSeconds) release(ctx, tr)
    } else {
      ctx.hero.note('ice_blast', undefined)
    }
    for (const [entity, f] of [...b.frost]) {
      const t = findTarget(ctx.team, entity)
      if (!t || ctx.now >= f.until) {
        f.fx.remove()
        b.frost.delete(entity)
        continue
      }
      if (ctx.now >= f.next) {
        f.next += 1
        hurt(ctx.player, entity, frostPerSecond, 'Frostbite')
      }
      // Low enough: it shatters.
      // Heroes and the game's creeps shatter too, as in Dota.
      const s = vitals(entity)
      if (s && s.health > 0 && s.health < s.max * shatterBelow) {
        hurt(ctx.player, entity, s.health + 1, 'Ice Blast shatter')
        play(shatterFx, t.position, { seconds: 2 })
        sound(entity, 'Ability.Kelvin.IceDome.Destroy')
        f.fx.remove()
        b.frost.delete(entity)
      }
    }
  },
  // frame stops while he's dead: a tracer left flying and the Frostbite looks would hang till he respawns.
  died(hero) {
    const b = blastOf(hero)
    if (b.tracer) hero.startCooldown('ice_blast', cooldown)
    b.tracer?.fx.remove()
    b.tracer = undefined
    hero.note('ice_blast', undefined)
    for (const f of b.frost.values()) f.fx.remove()
    b.frost.clear()
  },
  dispose(hero) {
    const b = blastOf(hero)
    b.tracer?.fx.remove()
    b.tracer = undefined
    for (const f of b.frost.values()) f.fx.remove()
    b.frost.clear()
  },
}
