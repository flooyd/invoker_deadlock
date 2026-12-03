// Magnetic Field: Arc Warden raises a field 300 across at the crosshair for
// 7 s. While he stands in it he attacks 60% faster, and every hit from an
// enemy outside the field misses him.
//
// Dota's top level: 900 range, 300 radius, 7 s, +120 attack speed, 100%
// evasion against attackers outside, 17 s cooldown (15 here). Dota shelters
// every ally in it; the mod only hears hits on Arc Warden himself, so it
// shelters him, and it can't tell an attack from a spell, so every blow from
// a unit outside misses (as Drunken Brawler's dodge does). The look is Dota's arc_warden_magnetic (CP1.x the radius) and
// arc_warden_magnetic_cast on him, with MagneticField.Cast and MagneticField.
import type { Vector } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { sound, soundAtPoint } from '../../../core/effects'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { groundPoint } from '../../common'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const range = 900
const radius = 300
const seconds = 7
const speed = 1.6
const field = dotaFx('particles/units/heroes/hero_arc_warden/arc_warden_magnetic.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const castFx = dotaOnly('particles/units/heroes/hero_arc_warden/arc_warden_magnetic_cast.vpcf')
const SOUND = {
  cast: dotaSound('Hero_ArcWarden.MagneticField.Cast', 'Abrams.Melee.Swing'),
  field: dotaSound('Hero_ArcWarden.MagneticField', ''),
}

interface FieldState {
  at?: Vector
  until: number
  shown?: Played
  fast: boolean
}

function fieldOf(hero: HeroRuntime): FieldState {
  return hero.state<FieldState>('magnetic_field', () => ({ until: 0, fast: false }))
}

const inside = (p: Vector, at: Vector) => Math.hypot(p.x - at.x, p.y - at.y) <= radius

function end(hero: HeroRuntime): void {
  const f = fieldOf(hero)
  f.shown?.remove()
  f.shown = undefined
  f.at = undefined
  f.until = 0
  if (f.fast) hero.setAttackSpeed(1)
  f.fast = false
}

export const magneticField: SimpleSpell = {
  id: 'magnetic_field',
  name: 'Magnetic Field',
  short: `A ${radius}u field for ${seconds}s: inside it you attack ${Math.round((speed - 1) * 100)}% faster and attacks from outside miss you.`,
  cooldown: 15,
  color: '#7fb0ff',
  icon: dotaIcon('arc_warden_magnetic_field'),
  anim: 'aw_cast2_magnetic_field',
  animSeconds: 0.4,
  cast(ctx) {
    end(ctx.hero)
    const at = groundPoint(ctx, range)
    const f = fieldOf(ctx.hero)
    f.at = at
    f.until = ctx.now + seconds
    f.shown = play(field, at, { points: { 1: { x: radius, y: radius, z: radius } }, seconds })
    playIf(castFx, ctx.pawn.position, { parent: ctx.pawn.entity, points: { 3: ctx.pawn.position }, seconds: 1 })
    sound(ctx.pawn.entity, SOUND.cast)
    soundAtPoint(at, SOUND.field, seconds)
    return true
  },
  frame(ctx) {
    const f = fieldOf(ctx.hero)
    if (!f.at) return
    if (ctx.now >= f.until) return end(ctx.hero)
    const fast = inside(ctx.pawn.position, f.at)
    if (fast !== f.fast) {
      f.fast = fast
      ctx.hero.setAttackSpeed(fast ? speed : 1)
    }
  },
  incoming(amount, hit, ctx) {
    const f = fieldOf(ctx.hero)
    if (!f.at || ctx.now >= f.until || !inside(ctx.pawn.position, f.at) || hit.attacker === undefined) return amount
    const foe = findTarget(ctx.team, hit.attacker)
    return foe && !inside(foe.position, f.at) ? 0 : amount
  },
  died(hero) {
    end(hero)
  },
  dispose(hero) {
    end(hero)
  },
}
