// Bedlam: Dark Willow sends Jex, her wisp, circling round her for 5.5 s,
// and every quarter second it shoots the nearest enemy within 300 of it for
// 150.
//
// Dota's top level: 5.5 s, Jex roams 200 from her, attacks every 0.25 s in
// 300 for 150 magical damage, 30 s cooldown (the same here). Its sister
// Terrorize (Dota's alternative ultimate) isn't ported: one key per spell.
// The look is Dota's: dark_willow_willowisp_ambient on Jex (a marker that
// circles her), dark_willow_willowisp_base_attack from Jex to each target
// (CP1 the unit, CP2.x the speed) bursting as dark_willow_willowisp_base_attack_explode
// (CP3 the unit), with WispStrike.Cast and WillOWisp.Damage.
import type { Vector, WorldObject } from 'modlock'

import { dt } from '../../../core/clock'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { addTicker, marker, sound } from '../../../core/effects'
import { flatDistance } from '../../../core/math'
import { findTarget, inRadius, type Target } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { chest } from '../../common'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const seconds = 5.5
const orbit = 200
/** spin is how fast Jex circles her, in turns a second. */
const spin = 0.6
const interval = 0.25
const reach = 300
const damage = 150
const boltSpeed = 1400
const wisp = dotaFx('particles/units/heroes/hero_dark_willow/dark_willow_willowisp_ambient.vpcf', 'particles/abilities/gigawatt/gigawatt_lightning_ball_zap.vpcf')
const bolt = dotaOnly('particles/units/heroes/hero_dark_willow/dark_willow_willowisp_base_attack.vpcf')
const pop = dotaOnly('particles/units/heroes/hero_dark_willow/dark_willow_willowisp_base_attack_explode.vpcf')
const SOUND = {
  cast: dotaSound('Hero_DarkWillow.WispStrike.Cast', 'Gigawatt.PowerSurge.Cast', 'ult'),
  hit: dotaSound('Hero_DarkWillow.WillOWisp.Damage', 'Damage.Send.Crit'),
}

interface Jex {
  until: number
  next: number
  angle: number
  body?: WorldObject
  look?: Played
}

function jexOf(hero: HeroRuntime): Jex {
  return hero.state<Jex>('bedlam', () => ({ until: 0, next: 0, angle: 0 }))
}

function recall(hero: HeroRuntime): void {
  const j = jexOf(hero)
  j.look?.remove()
  j.body?.remove()
  j.look = undefined
  j.body = undefined
  j.until = 0
  hero.note('bedlam', undefined)
}

export const bedlam: SimpleSpell = {
  id: 'bedlam',
  name: 'Bedlam',
  short: `Jex circles you for ${seconds}s, shooting the nearest enemy within ${reach}u of it every ${interval}s: ${damage} each.`,
  cooldown: 30,
  color: '#ff7ad9',
  icon: dotaIcon('dark_willow_bedlam'),
  anim: 'cast4_wisp_self',
  animSeconds: 0.5,
  cast(ctx) {
    recall(ctx.hero)
    const j = jexOf(ctx.hero)
    j.until = ctx.now + seconds
    j.next = ctx.now + interval
    j.angle = 0
    const at = chest(ctx.pawn, 60)
    j.body = marker(at)
    j.look = play(wisp, at, j.body ? { parent: j.body.entity() } : {})
    sound(ctx.pawn.entity, SOUND.cast)
    return true
  },
  frame(ctx) {
    const j = jexOf(ctx.hero)
    if (j.until === 0) return
    if (ctx.now >= j.until) return recall(ctx.hero)
    j.angle += spin * Math.PI * 2 * dt()
    const c = chest(ctx.pawn, 60)
    const here: Vector = { x: c.x + Math.cos(j.angle) * orbit, y: c.y + Math.sin(j.angle) * orbit, z: c.z }
    j.body?.move(here)
    ctx.hero.note('bedlam', `${Math.ceil(j.until - ctx.now)}s`)
    if (ctx.now < j.next) return
    j.next += interval
    let best: Target | undefined
    let bestD = Infinity
    for (const t of inRadius(ctx.team, here, reach)) {
      const d = flatDistance(t.position, here)
      if (d < bestD) {
        bestD = d
        best = t
      }
    }
    if (!best) return
    const target = best
    const { player, team } = ctx
    const shot = playIf(bolt, here, { follow: { 1: target.entity }, points: { 2: { x: boltSpeed, y: 0, z: 0 } } })
    let flown = 0
    const travel = Math.max(0.05, bestD / boltSpeed)
    addTicker((_t, dt) => {
      flown += dt
      if (flown < travel) return true
      shot?.remove()
      const t = findTarget(team, target.entity)
      if (!t) return false
      playIf(pop, t.position, { parent: t.entity, points: { 3: t.position }, seconds: 1 })
      sound(t.entity, SOUND.hit)
      hurt(player, t.entity, damage, 'Bedlam')
      return false
    })
  },
  died(hero) {
    recall(hero)
  },
  dispose(hero) {
    recall(hero)
  },
}
