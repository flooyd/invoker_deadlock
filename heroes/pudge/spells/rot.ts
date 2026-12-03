// Rot: a toggle. While on, a cloud of rot pours off Pudge, damaging and
// slowing every enemy near him, and eating at Pudge himself a little.
// Dota's top level: 250 radius, 120 damage a second in 0.2 s ticks, 32% slow.
// (Dota's Rot hurts Pudge as much as his enemies; here it's 15 a second, so
// a Deadlock health pool can keep it on.)
//
// The look and sound are Dota's: pudge_rot around him (CP1 = radius),
// pudge_rot_recipient on each enemy inside it, and Hero_Pudge.Rot, an 11 s
// loop file, played again for as long as Rot is on and cut when it goes off.
import { damage } from 'modlock'

import { dotaSound, repeatSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, Marks, play, type Played } from '../../../core/dotafx'
import { slow } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const radius = 250
const perSecond = 120
const selfPerSecond = 15
const tick = 0.2
const slowFactor = 1 - 0.32
const cloud = dotaFx('particles/units/heroes/hero_pudge/pudge_rot.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const recipient = dotaOnly('particles/units/heroes/hero_pudge/pudge_rot_recipient.vpcf')
const loop = dotaSound('Hero_Pudge.Rot', 'Damage.Receive.Poison')
/** loopSeconds is rot.mp3's length, when it is played again. */
const loopSeconds = 11.1

interface RotState {
  on: boolean
  next: number
  shown?: Played
  quiet: () => void
  rotting: Marks
}

function rotOf(hero: HeroRuntime): RotState {
  return hero.state<RotState>('rot', () => ({ on: false, next: 0, quiet: () => {}, rotting: new Marks(recipient) }))
}

function stop(hero: HeroRuntime): void {
  const r = rotOf(hero)
  r.on = false
  r.shown?.remove()
  r.shown = undefined
  r.quiet()
  r.quiet = () => {}
  r.rotting.clear()
  hero.note('rot', undefined)
}

export const rot: SimpleSpell = {
  id: 'rot',
  name: 'Rot',
  short: `Toggle: ${perSecond}/s and a ${Math.round((1 - slowFactor) * 100)}% slow to enemies in ${radius}u (${selfPerSecond}/s to you).`,
  cooldown: 0.5,
  color: '#8cbf3f',
  icon: dotaIcon('pudge_rot'),
  cast(ctx) {
    const r = rotOf(ctx.hero)
    if (r.on) {
      stop(ctx.hero)
      return true
    }
    r.on = true
    r.next = ctx.now
    r.shown = play(cloud, ctx.pawn.position, { parent: ctx.pawn.entity, points: { 1: { x: radius, y: radius, z: radius } } })
    r.quiet = repeatSound(ctx.pawn.entity, loop, loopSeconds)
    ctx.hero.note('rot', 'ON')
    return true
  },
  frame(ctx) {
    const r = rotOf(ctx.hero)
    r.rotting.sweep(ctx.now)
    if (!r.on || ctx.now < r.next) return
    r.next = ctx.now + tick
    for (const t of inRadius(ctx.team, ctx.pawn.position, radius)) {
      hurt(ctx.player, t.entity, perSecond * tick, 'Rot')
      slow(t.entity, 0.5, slowFactor)
      r.rotting.mark(t.entity, t.position, ctx.now + tick * 2)
    }
    // Rot hurts Pudge too, but never kills him.
    if (ctx.pawn.health > selfPerSecond) damage({ victim: ctx.pawn.entity, amount: Math.round(selfPerSecond * tick) })
  },
  died(hero) {
    stop(hero)
  },
  dispose(hero) {
    stop(hero)
  },
}
