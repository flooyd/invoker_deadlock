// Omnislash: Juggernaut leaps to the enemy under his crosshair (up to 450
// away) and slashes it, then keeps leaping to random enemies within 425 of
// the last one, slashing each, for 3.5 s or until none are left. Nothing can
// hurt him meanwhile. Each slash is his attack +35 and can crit (Blade
// Dance), as in Dota.
//
// A channel (his input is held; another key or death ends it) moved with
// player.move each slash, which leaves the camera alone.
import type { Vector } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { add, flat, scale, sub } from '../../../core/math'
import { findTarget, inRadius, type Target } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { chest, pickTarget } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'
import { bladeDance } from './blade_dance'

const range = 450
const jump = 425
const seconds = 3.5
const interval = 0.35
const bonus = 35
/** beside is how far from the target Juggernaut lands. */
const beside = 70
const slashFx = dotaFx('particles/units/heroes/hero_juggernaut/juggernaut_omni_slash_tgt.vpcf', 'particles/abilities/melee/melee_impact_heavy.vpcf')
const trailFx = dotaFx('particles/units/heroes/hero_juggernaut/juggernaut_omni_slash_trail.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf')
const endFx = dotaFx('particles/units/heroes/hero_juggernaut/juggernaut_omni_end.vpcf', 'particles/abilities/heavy_barrage_explode.vpcf')

export const omnislash: SimpleSpell = {
  id: 'omnislash',
  name: 'Omnislash',
  short: `Leap to the enemy you aim at and slash enemies within ${jump} for ${seconds}s, untouchable. Slashes crit.`,
  cooldown: 120,
  color: '#ff6a4a',
  icon: dotaIcon('juggernaut_omni_slash'),
  cast(ctx) {
    const first = pickTarget(ctx, range)
    if (!first) return `Aim at an enemy within ${range}`
    const { player, team } = ctx
    const base = (ctx.hero.attack?.damage ?? 80) + bonus
    let current: Target | undefined = first
    let next = 0
    let at: Vector = ctx.pawn.position
    sound(ctx.pawn.entity, dotaSound('Hero_Juggernaut.OmniSlash', 'Shiv.Flash.Leap', 'ult'))
    const slash = (c: import('../../simple').SimpleSpellContext, t: Target) => {
      // Land beside the target, on the side Juggernaut comes from.
      const from = at
      const away = flat(sub(from, t.position))
      at = add(t.position, scale(away.x === 0 && away.y === 0 ? { x: 1, y: 0, z: 0 } : away, beside))
      at = { ...at, z: t.position.z }
      player.move(at, { pitch: 0, yaw: (Math.atan2(-away.y, -away.x) * 180) / Math.PI, roll: 0 })
      play(trailFx, from, { points: { 0: chest({ position: from }), 1: chest({ position: at }) }, seconds: 0.6 })
      play(slashFx, chest(t), { points: { 2: chest({ position: at }), 3: chest(t) }, seconds: 1 })
      hurt(player, t.entity, bladeDance(base, t, c, true), 'Omnislash')
      sound(t.entity, dotaSound('Hero_Juggernaut.OmniSlash.Damage', 'Shiv.Flash.Slash'))
    }
    ctx.hero.channel({
      id: 'omnislash',
      seconds,
      anim: 'omni_anim',
      tick(c, elapsed) {
        if (elapsed < next) return
        next += interval
        // The first slash is on the aimed enemy; then a random one near the last.
        let t: Target | undefined = current ? findTarget(team, current.entity) : undefined
        if (elapsed > 0.01 || !t) {
          const around = inRadius(team, t?.position ?? at, jump)
          t = around[Math.floor(Math.random() * around.length)]
        }
        if (!t) {
          c.hero.stopChannel(true)
          return
        }
        current = t
        slash(c, t)
      },
      end() {
        play(endFx, at, { seconds: 2 })
        const pawn = player.pawn()
        if (pawn) sound(pawn.entity, 'Shiv.Flash.Impact')
      },
    })
    return true
  },
  incoming(amount, _hit, ctx) {
    return ctx.hero.channeling === 'omnislash' ? 0 : amount
  },
}
