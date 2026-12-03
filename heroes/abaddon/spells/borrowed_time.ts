// Borrowed Time: for 6 s every blow that would hurt Abaddon heals him
// instead, and casting it dispels him. If it is ready and a blow would take
// him below 400 health, it casts itself.
//
// Dota's top level: 6 s, a 400 health trigger, a strong dispel, 65 s
// cooldown (60 here). The look is Dota's abaddon_borrowed_time on him and
// abaddon_borrowed_time_heal as blows heal him, with Hero_Abaddon.BorrowedTime.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { cleanse } from '../../../core/status'
import { dotaIcon } from '../../../hud/icons'
import type { HeroRuntime, SimpleSpell, SimpleSpellContext } from '../../simple'

const seconds = 6
const threshold = 400
const cooldown = 60
const aura = dotaFx('particles/units/heroes/hero_abaddon/abaddon_borrowed_time.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const healFx = dotaOnly('particles/units/heroes/hero_abaddon/abaddon_borrowed_time_heal.vpcf')
const castSound = dotaSound('Hero_Abaddon.BorrowedTime', 'Abrams.Melee.Swing', 'ult')

interface BorrowedState {
  until: number
  shown?: Played
  lastHealFx: number
}

function borrowedOf(hero: HeroRuntime): BorrowedState {
  return hero.state<BorrowedState>('borrowed', () => ({ until: 0, lastHealFx: 0 }))
}

function begin(ctx: SimpleSpellContext): void {
  const b = borrowedOf(ctx.hero)
  b.shown?.remove()
  b.until = ctx.now + seconds
  b.shown = play(aura, ctx.pawn.position, { parent: ctx.pawn.entity, seconds })
  cleanse(ctx.pawn.entity)
  sound(ctx.pawn.entity, castSound)
  ctx.hero.look?.play('borrow_time_cast', 0.5, ctx.now)
}

function end(hero: HeroRuntime): void {
  const b = borrowedOf(hero)
  b.until = 0
  b.shown?.remove()
  b.shown = undefined
  hero.note('borrowed_time', undefined)
}

export const borrowedTime: SimpleSpell = {
  id: 'borrowed_time',
  name: 'Borrowed Time',
  short: `${seconds}s: damage heals you instead, and a dispel. Casts itself if a blow would take you below ${threshold}.`,
  cooldown,
  color: '#3ad1c9',
  icon: dotaIcon('abaddon_borrowed_time'),
  anim: 'borrow_time_cast',
  animSeconds: 0.4,
  cast(ctx) {
    begin(ctx)
    return true
  },
  incoming(amount, _hit, ctx) {
    const b = borrowedOf(ctx.hero)
    if (ctx.now >= b.until && ctx.pawn.health - amount < threshold && ctx.hero.cooldownLeft('borrowed_time') <= 0) {
      begin(ctx)
      ctx.hero.startCooldown('borrowed_time', cooldown)
    }
    if (ctx.now >= b.until) return amount
    ctx.player.heal(amount)
    if (ctx.now - b.lastHealFx > 0.4) {
      b.lastHealFx = ctx.now
      playIf(healFx, ctx.pawn.position, { parent: ctx.pawn.entity, points: { 1: ctx.pawn.position }, seconds: 1 })
    }
    return 0
  },
  frame(ctx) {
    const b = borrowedOf(ctx.hero)
    if (b.until === 0) return
    if (ctx.now >= b.until) return end(ctx.hero)
    ctx.hero.note('borrowed_time', `${Math.ceil(b.until - ctx.now)}s`)
  },
  died(hero) {
    end(hero)
  },
  dispose(hero) {
    end(hero)
  },
}
