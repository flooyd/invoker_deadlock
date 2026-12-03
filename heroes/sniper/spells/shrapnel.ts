// Shrapnel: Sniper lobs a shell at the crosshair and it bursts into a rain of
// shrapnel over the area for a while: everyone inside takes damage each
// second and is slowed. Three charges, each restoring on its own timer, as in
// Dota. Dota's top level: 475 radius, 75 a second for 10 s, 25% slow, 1.2 s
// before it lands, a charge back every 35 s. The shatter sounds where it bursts.
import { after } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { addTicker, sound, soundAtPoint } from '../../../core/effects'
import { slow } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import { groundPoint, handOf } from '../../common'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const range = 1800
const radius = 475
const seconds = 10
const perSecond = 75
const slowFactor = 0.75
const delay = 1.2
const maxCharges = 3
const recharge = 35
const launch = dotaFx('particles/units/heroes/hero_sniper/sniper_shrapnel_launch.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const rain = dotaFx('particles/units/heroes/hero_sniper/sniper_shrapnel.vpcf', 'particles/abilities/inferno/inferno_incendiary_ground_fire.vpcf')

interface Charges {
  left: number
  /** next is when the next charge comes back (0: all full). */
  next: number
}

function chargesOf(hero: HeroRuntime): Charges {
  return hero.state<Charges>('shrapnel', () => ({ left: maxCharges, next: 0 }))
}

export const shrapnel: SimpleSpell = {
  id: 'shrapnel',
  name: 'Shrapnel',
  short: `${maxCharges} charges: shrapnel rains on ${radius}u for ${seconds}s, ${perSecond}/s and a slow.`,
  cooldown: recharge,
  manualCooldown: true,
  color: '#e0a050',
  icon: dotaIcon('sniper_shrapnel'),
  anim: 'MGC_sniper_schrapnal_anim',
  animSeconds: 0.5,
  cast(ctx) {
    const c = chargesOf(ctx.hero)
    if (c.left <= 0) return `Shrapnel: no charges (${Math.max(0, c.next - ctx.now).toFixed(1)}s)`
    c.left--
    if (c.next === 0) c.next = ctx.now + recharge
    if (c.left === 0) ctx.hero.startCooldown('shrapnel', c.next - ctx.now)
    const at = groundPoint(ctx, range)
    play(launch, handOf(ctx), { points: { 1: { ...at, z: at.z + 600 } }, seconds: 1.5 })
    sound(ctx.pawn.entity, dotaSound('Hero_Sniper.ShrapnelShoot', 'Priest.Grenade.Cast'))
    const { player, team } = ctx
    after(delay, () => {
      play(rain, at, { points: { 1: { x: radius, y: 1, z: 1 } }, seconds })
      soundAtPoint(at, dotaSound('Hero_Sniper.ShrapnelShatter', 'Priest.Grenade.Explode'))
      let left = seconds
      let tick = 0
      addTicker((_now, dt) => {
        left -= dt
        tick += dt
        if (tick >= 0.5) {
          tick -= 0.5
          for (const t of inRadius(team, at, radius)) {
            hurt(player, t.entity, perSecond * 0.5, 'Shrapnel')
            slow(t.entity, 0.6, slowFactor)
          }
        }
        return left > 0
      })
    })
    return true
  },
  frame(ctx) {
    const c = chargesOf(ctx.hero)
    if (c.next > 0 && ctx.now >= c.next) {
      c.left = Math.min(maxCharges, c.left + 1)
      c.next = c.left < maxCharges ? ctx.now + recharge : 0
    }
    ctx.hero.note('shrapnel', `${c.left} charge${c.left === 1 ? '' : 's'}`)
  },
}
