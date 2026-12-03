// Track: Bounty Hunter marks the enemy under the crosshair for 25 s. A
// tracked enemy takes 14% more from his blows and shurikens, and Shuriken
// Toss bounces between tracked enemies. Casting it doesn't break Shadow Walk.
//
// Dota's top level: 1000 range, 25 s, +14% damage taken, gold for Bounty
// Hunter (240) and nearby allies (120) when it dies, true sight, 4 s
// cooldown. Deadlock has no gold to give and the mod can't make other
// players' damage hit harder, so the amplification counts on his own
// damage only, and there is no bounty. The look is Dota's
// bounty_hunter_track_cast from his hand to it and
// bounty_hunter_track_shield over it while it lasts, with Target.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, Marks, play } from '../../../core/dotafx'
import { now } from '../../../core/clock'
import { sound } from '../../../core/effects'
import { dotaIcon } from '../../../hud/icons'
import { handOf, pickTarget } from '../../common'
import type { SimpleSpell } from '../../simple'

const range = 1000
const seconds = 25
const amp = 1.14
const cast = dotaFx('particles/units/heroes/hero_bounty_hunter/bounty_hunter_track_cast.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const marked = new Marks(dotaOnly('particles/units/heroes/hero_bounty_hunter/bounty_hunter_track_shield.vpcf'), 120)
const trackSound = dotaSound('Hero_BountyHunter.Target', 'Abrams.Melee.Swing')

const tracked = new Map<number, number>()

/** isTracked reports whether Bounty Hunter's Track is on the unit now. */
export function isTracked(entity: number): boolean {
  return now() < (tracked.get(entity) ?? 0)
}

/** trackAmp is how much harder Bounty Hunter hits the unit (1.14 when tracked). */
export function trackAmp(entity: number): number {
  return isTracked(entity) ? amp : 1
}

export const track: SimpleSpell = {
  id: 'track',
  name: 'Track',
  short: `Track an enemy for ${seconds}s: it takes ${Math.round((amp - 1) * 100)}% more from you, and shurikens bounce between the tracked.`,
  cooldown: 4,
  color: '#e0b030',
  icon: dotaIcon('bounty_hunter_track'),
  anim: 'cast_tracker_anim',
  animSeconds: 0.4,
  cast(ctx) {
    const target = pickTarget(ctx, range, 15)
    if (!target) return 'No enemy to track'
    play(cast, handOf(ctx), { points: { 1: target.position }, seconds: 1 })
    sound(target.entity, trackSound)
    tracked.set(target.entity, ctx.now + seconds)
    marked.mark(target.entity, target.position, ctx.now + seconds)
    return true
  },
  modifyAttack(amount, target) {
    return amount * trackAmp(target.entity)
  },
  frame(ctx) {
    marked.sweep(ctx.now)
    for (const [entity, until] of tracked) if (ctx.now >= until) tracked.delete(entity)
  },
  dispose() {
    marked.clear()
    tracked.clear()
  },
}
