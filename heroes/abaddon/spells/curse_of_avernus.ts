// Curse of Avernus: a passive. Abaddon's blows (and Mist Coil) curse an enemy
// for 3 s: slowed 25% and burning for 36 a second. While he strikes a cursed
// foe his own attacks come 45% faster.
//
// Dota's top level: 3 s, 25% slow, 36 a second, +30 attack speed for every
// attacker of a cursed unit and 1.5x that for Abaddon (+45 here, as x1.45).
// Dota's old Curse silenced on the fourth hit; the current one doesn't. The
// look is Dota's abaddon_curse_frostmourne_debuff on the cursed and
// abaddon_frost_buff on Abaddon while he's quickened.
import { type Player } from 'modlock'

import { dotaFx, dotaOnly, Marks, play, type Played } from '../../../core/dotafx'
import { now } from '../../../core/clock'
import { addTicker } from '../../../core/effects'
import { slow } from '../../../core/status'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const seconds = 3
const perSecond = 36
const slowFactor = 0.75
const quicken = 1.45
const cursedLook = new Marks(dotaFx('particles/units/heroes/hero_abaddon/abaddon_curse_frostmourne_debuff.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'), 0)
const quickLook = dotaOnly('particles/units/heroes/hero_abaddon/abaddon_frost_buff.vpcf')

/** until is each cursed unit's curse end; one ticker burns them all. */
const until = new Map<number, { end: number; next: number; by: Player; team: number }>()
let ticking = false
/** lastRun is when the ticker last ran: a world reload drops tickers, so a stale flag must not stop a new one. */
let lastRun = 0

/** curseHit curses (or renews the curse on) an enemy Abaddon struck. */
export function curseHit(by: Player, entity: number, team = by.pawn()?.team ?? 0): void {
  const at = now()
  const t = findTarget(team, entity)
  if (!t) return
  const prior = until.get(entity)
  until.set(entity, { end: at + seconds, next: prior?.next ?? at + 0.5, by, team })
  slow(entity, seconds, slowFactor)
  cursedLook.mark(entity, t.position, at + seconds)
  if (ticking && at - lastRun < 0.5) return
  ticking = true
  lastRun = at
  addTicker((t2) => {
    lastRun = t2
    for (const [e, c] of until) {
      const u = findTarget(c.team, e)
      if (!u || t2 >= c.end) {
        until.delete(e)
        continue
      }
      if (t2 >= c.next) {
        c.next += 0.5
        hurt(c.by, e, perSecond / 2, 'Curse of Avernus')
      }
    }
    cursedLook.sweep(t2)
    ticking = until.size > 0
    return ticking
  })
}

/** cursed reports whether entity carries the curse now. */
export function cursed(entity: number): boolean {
  const c = until.get(entity)
  return c !== undefined && now() < c.end
}

interface QuickState {
  on: boolean
  shown?: Played
}

function quickOf(hero: HeroRuntime): QuickState {
  return hero.state<QuickState>('avernus', () => ({ on: false }))
}

function calm(hero: HeroRuntime): void {
  const q = quickOf(hero)
  if (!q.on) return
  q.on = false
  q.shown?.remove()
  q.shown = undefined
  hero.setAttackSpeed(1)
}

export const curseOfAvernus: SimpleSpell = {
  id: 'curse_of_avernus',
  name: 'Curse of Avernus',
  short: `Passive: hits curse for ${seconds}s (${perSecond}/s, ${Math.round((1 - slowFactor) * 100)}% slow); you attack ${Math.round((quicken - 1) * 100)}% faster at a cursed foe.`,
  cooldown: 0,
  passive: true,
  color: '#7fb6d9',
  icon: dotaIcon('abaddon_frostmourne'),
  cast() {
    return true
  },
  attackHit(target, ctx) {
    curseHit(ctx.player, target.entity, ctx.team)
    const q = quickOf(ctx.hero)
    if (q.on) return
    q.on = true
    ctx.hero.setAttackSpeed(quicken)
    if (quickLook) q.shown = play(quickLook, ctx.pawn.position, { parent: ctx.pawn.entity })
  },
  frame(ctx) {
    const q = quickOf(ctx.hero)
    // Quickened only while some cursed foe is close enough to strike.
    if (q.on && ![...until.keys()].some((e) => cursed(e) && findTarget(ctx.team, e) !== undefined)) calm(ctx.hero)
  },
  died(hero) {
    calm(hero)
  },
  dispose(hero) {
    calm(hero)
  },
}
