// Firefly: for 15 s Batrider takes to the air, flying ever faster and
// leaving a trail of fire. Enemies within 250 of the trail burn for 80 a
// second.
//
// Dota's top level: 15 s, 250 radius, 80 a second, up to +30% move speed
// (Deadlock's speed boost), flying, 30 s cooldown (24 here). He doesn't
// leave the ground here (the mod can't fly a hero). The look is Dota's
// batrider_firefly on him and batrider_firefly_path every 150 of the trail,
// with Firefly.Cast and Firefly.loop.
import type { Vector } from 'modlock'

import { dotaSound, loopSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { haste } from '../../../core/status'
import { enemiesOf } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const seconds = 15
const radius = 250
const perSecond = 80
const step = 150
const wings = dotaFx('particles/units/heroes/hero_batrider/batrider_firefly.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const trailFx = dotaOnly('particles/units/heroes/hero_batrider/batrider_firefly_path.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Batrider.Firefly.Cast', 'Abrams.Melee.Swing'),
  loop: dotaSound('Hero_Batrider.Firefly.loop', ''),
}

interface FlyState {
  until: number
  next: number
  trail: Vector[]
  shown: Played[]
  quiet: () => void
}

function flyOf(hero: HeroRuntime): FlyState {
  return hero.state<FlyState>('firefly', () => ({ until: 0, next: 0, trail: [], shown: [], quiet: () => {} }))
}

function land(hero: HeroRuntime): void {
  const f = flyOf(hero)
  f.until = 0
  for (const p of f.shown) p.remove()
  f.shown = []
  f.trail = []
  f.quiet()
  f.quiet = () => {}
  hero.note('firefly', undefined)
}

export const firefly: SimpleSpell = {
  id: 'firefly',
  name: 'Firefly',
  short: `${seconds}s: faster, leaving fire that burns enemies within ${radius}u of your trail for ${perSecond}/s.`,
  cooldown: 24,
  color: '#ffa500',
  icon: dotaIcon('batrider_firefly'),
  anim: 'firefly_start_anim',
  animSeconds: 0.4,
  cast(ctx) {
    land(ctx.hero)
    const f = flyOf(ctx.hero)
    f.until = ctx.now + seconds
    f.next = ctx.now + 0.5
    f.trail = [ctx.pawn.position]
    f.shown.push(play(wings, ctx.pawn.position, { parent: ctx.pawn.entity, seconds }))
    sound(ctx.pawn.entity, SOUND.cast)
    f.quiet = loopSound(ctx.pawn.entity, SOUND.loop)
    haste(ctx.pawn.entity, seconds)
    return true
  },
  frame(ctx) {
    const f = flyOf(ctx.hero)
    if (f.until === 0) return
    if (ctx.now >= f.until) return land(ctx.hero)
    ctx.hero.note('firefly', `${Math.ceil(f.until - ctx.now)}s`)
    const last = f.trail[f.trail.length - 1]
    const here = ctx.pawn.position
    if (Math.hypot(here.x - last.x, here.y - last.y) >= step) {
      f.trail.push(here)
      const p = playIf(trailFx, here, { points: { 1: { x: radius, y: radius, z: radius } }, seconds: f.until - ctx.now })
      if (p) f.shown.push(p)
    }
    if (ctx.now < f.next) return
    f.next += 0.5
    for (const t of enemiesOf(ctx.team)) {
      const near = f.trail.some((p) => Math.hypot(t.position.x - p.x, t.position.y - p.y) <= radius && Math.abs(t.position.z - p.z) < 300)
      if (near) hurt(ctx.player, t.entity, perSecond / 2, 'Firefly')
    }
  },
  died(hero) {
    land(hero)
  },
  dispose(hero) {
    land(hero)
  },
}
