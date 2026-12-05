// Ice Vortex: Ancient Apparition opens a vortex of ice at the crosshair (up to
// 1200 away) for 12 s. Enemies inside are slowed 25%, take 40 damage a
// second, and take 20% more from his spells (iceAmp), as in Dota, where the
// vortex amplifies magic damage.
import type { Vector } from 'modlock'

import { dotaSound, repeatSound } from '../../../core/dotasound'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { marker, sound } from '../../../core/effects'
import { slow } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { groundPoint } from '../../common'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const range = 1200
const radius = 275
const seconds = 12
const slowFactor = 0.75
const perSecond = 40
const amp = 1.2
const tick = 0.5
/** loop is the vortex's hum (ice_vortex_lp), played again every loopSeconds (its length) while it lasts. */
const loop = dotaSound('Hero_Ancient_Apparition.IceVortex.lp', '')
const loopSeconds = 6.3
const vortexFx = dotaFx('particles/units/heroes/hero_ancient_apparition/ancient_ice_vortex.vpcf', 'particles/abilities/kelvin/kelvin_ice_grenade_slow.vpcf')

interface Vortex {
  at: Vector
  until: number
  next: number
  fx: Played
  /** quiet stops the hum and removes what carries it. */
  quiet: () => void
}

function vorticesOf(hero: HeroRuntime): Vortex[] {
  return hero.state<Vortex[]>('ice_vortex', () => [])
}

/** iceAmp is how much more an enemy at position takes from Ancient Apparition (inside a vortex: x1.2). */
export function iceAmp(hero: HeroRuntime, position: Vector, now: number): number {
  for (const v of vorticesOf(hero)) {
    if (now < v.until && Math.hypot(position.x - v.at.x, position.y - v.at.y) <= radius) return amp
  }
  return 1
}

export const iceVortex: SimpleSpell = {
  id: 'ice_vortex',
  name: 'Ice Vortex',
  short: `A vortex at the crosshair (${seconds}s): enemies in it are slowed, take ${perSecond}/s and ${Math.round((amp - 1) * 100)}% more from your spells.`,
  cooldown: 4,
  color: '#9ad8ff',
  icon: dotaIcon('ancient_apparition_ice_vortex'),
  anim: 'aa_icevortex_anim',
  animSeconds: 0.5,
  cast(ctx) {
    const at = groundPoint(ctx, range)
    const fx = play(vortexFx, at, { points: { 5: { x: radius, y: 0, z: 0 } } })
    // The hum sits on a marker of its own at the vortex: a sound stops with its entity.
    const carrier = marker(at)
    const stop = repeatSound(carrier, loop, loopSeconds)
    const quiet = () => {
      stop()
      carrier?.remove()
    }
    vorticesOf(ctx.hero).push({ at, until: ctx.now + seconds, next: ctx.now, fx, quiet })
    sound(ctx.pawn.entity, dotaSound('Hero_Ancient_Apparition.IceVortexCast', 'Kelvin.IceDome.Cast'))
    return true
  },
  frame(ctx) {
    const list = vorticesOf(ctx.hero)
    for (const v of [...list]) {
      if (ctx.now >= v.until) {
        v.fx.remove()
        v.quiet()
        list.splice(list.indexOf(v), 1)
        continue
      }
      const inside = inRadius(ctx.team, v.at, radius)
      for (const t of inside) slow(t.entity, 0.3, slowFactor)
      while (ctx.now >= v.next) {
        v.next += tick
        for (const t of inside) hurt(ctx.player, t.entity, perSecond * tick * amp, 'Ice Vortex')
      }
    }
  },
  // frame stops while he's dead: end the vortices rather than leave them humming, doing nothing.
  died(hero) {
    for (const v of vorticesOf(hero)) {
      v.fx.remove()
      v.quiet()
    }
    vorticesOf(hero).length = 0
  },
  dispose(hero) {
    for (const v of vorticesOf(hero)) {
      v.fx.remove()
      v.quiet()
    }
    vorticesOf(hero).length = 0
  },
}
