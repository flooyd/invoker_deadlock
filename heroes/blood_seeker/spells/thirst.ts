// Thirst (passive): Bloodseeker smells blood. While an enemy hero anywhere,
// or any enemy unit within 2500, is below half health he runs faster, and
// his eyes and blades glow.
//
// Dota's top level: up to +36% move speed, growing as wounded enemy heroes'
// health falls from 100% to 25%, stacking per hero, uncapped speed, vision
// of heroes under 25%. Here the bonus is Deadlock's speed boost, on or off
// (it has no strength), from half health down; mobs count within 2500 so it
// works on practice targets too; no vision. The look is Dota's
// bloodseeker_thirst_owner on him while he hunts, with Thirst.Cast when it
// starts.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { flatDistance } from '../../../core/math'
import { haste } from '../../../core/status'
import { enemiesOf } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { vitals } from '../../common'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const threshold = 0.5
const mobReach = 2500
const every = 0.5
const glow = dotaFx('particles/units/heroes/hero_bloodseeker/bloodseeker_thirst_owner.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const thirstSound = dotaSound('Hero_Bloodseeker.Thirst.Cast', '')

interface ThirstState {
  next: number
  shown?: Played
}

function thirstOf(hero: HeroRuntime): ThirstState {
  return hero.state<ThirstState>('thirst', () => ({ next: 0 }))
}

function quench(hero: HeroRuntime): void {
  const s = thirstOf(hero)
  s.shown?.remove()
  s.shown = undefined
  hero.note('thirst', undefined)
}

export const thirst: SimpleSpell = {
  id: 'thirst',
  name: 'Thirst',
  short: `Passive: while an enemy is below ${threshold * 100}% health you run faster.`,
  cooldown: 0,
  passive: true,
  color: '#ff4040',
  icon: dotaIcon('bloodseeker_thirst'),
  cast() {
    return 'Thirst is passive'
  },
  frame(ctx) {
    const s = thirstOf(ctx.hero)
    if (ctx.now < s.next) return
    s.next = ctx.now + every
    const me = ctx.pawn.position
    const wounded = enemiesOf(ctx.team).some((t) => {
      if (t.kind !== 'hero' && flatDistance(t.position, me) > mobReach) return false
      const v = vitals(t.entity)
      return v !== undefined && v.health > 0 && v.health < v.max * threshold
    })
    if (!wounded) {
      if (s.shown) quench(ctx.hero)
      return
    }
    haste(ctx.pawn.entity, every + 0.2)
    if (!s.shown) {
      s.shown = play(glow, me, { parent: ctx.pawn.entity })
      sound(ctx.pawn.entity, thirstSound)
      ctx.hero.note('thirst', 'THIRST')
    }
  },
  died(hero) {
    quench(hero)
  },
  dispose(hero) {
    quench(hero)
  },
}
