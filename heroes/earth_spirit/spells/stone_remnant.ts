// Stone Remnant (V): Earth Spirit calls a stone down at the crosshair. It
// does nothing by itself; his other abilities use it (heroes/earth_spirit/
// remnants.ts). Charges as in Dota: 7, each coming back after 18 s; a
// remnant stands for 60 s.
import { yawOf, flat, sub } from '../../../core/math'
import { dotaIcon } from '../../../hud/icons'
import { groundPoint } from '../../common'
import type { HeroRuntime, SimpleSpell } from '../../simple'
import { clearRemnants, expireRemnants, placeRemnant, remnantsOf } from '../remnants'

const range = 1100
const maxCharges = 7
const recharge = 18

interface Charges {
  left: number
  /** next is when the next charge comes back (0: all full). */
  next: number
}

function chargesOf(hero: HeroRuntime): Charges {
  return hero.state<Charges>('stone_remnant', () => ({ left: maxCharges, next: 0 }))
}

export const stoneRemnant: SimpleSpell = {
  id: 'stone_remnant',
  name: 'Stone Remnant',
  short: `Call a stone at the crosshair (${maxCharges} charges). Smash, Grip, Roll and Magnetize use it.`,
  cooldown: recharge,
  manualCooldown: true,
  color: '#b89a6a',
  icon: dotaIcon('earth_spirit_stone_caller'),
  anim: 'ability_04_stone_caller_anim',
  animSeconds: 0.4,
  cast(ctx) {
    const c = chargesOf(ctx.hero)
    if (c.left <= 0) return `Stone Remnant: no charges (${Math.max(0, c.next - ctx.now).toFixed(0)}s)`
    const at = groundPoint(ctx, range)
    if (!placeRemnant(ctx.hero, at, ctx.now, yawOf(flat(sub(at, ctx.pawn.position))))) return 'The stone could not be placed here'
    c.left--
    if (c.next === 0) c.next = ctx.now + recharge
    if (c.left === 0) ctx.hero.startCooldown('stone_remnant', c.next - ctx.now)
    return true
  },
  frame(ctx) {
    const c = chargesOf(ctx.hero)
    if (c.next > 0 && ctx.now >= c.next) {
      c.left = Math.min(maxCharges, c.left + 1)
      c.next = c.left < maxCharges ? ctx.now + recharge : 0
    }
    expireRemnants(ctx.hero, ctx.now)
    const standing = remnantsOf(ctx.hero).length
    ctx.hero.note('stone_remnant', `${c.left} left${standing ? ` · ${standing} up` : ''}`)
  },
  dispose(hero) {
    clearRemnants(hero)
  },
}
