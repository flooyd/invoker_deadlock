// Flamebreak: Batrider hurls a cocktail at the crosshair (up to 1300). It
// bursts in a 400 circle: 120 damage, enemies flung 250 back, then burning
// for 40 a second and slowed 24% for 5 s.
//
// Dota's top level: 1300 range, 400 radius, 120 impact, 40 a second for
// 5 s, 24% slow, 250 knockback, 13 s cooldown (11 here). Mobs are flung
// (`push`); a hero can't be, so it is only burned. The look is Dota's
// batrider_flamebreak flying itself (CP1 its velocity),
// batrider_flamebreak_explosion where it bursts (CP3, CP5 the point) and
// batrider_flamebreak_debuff on the burning, with Flamebreak and
// Flamebreak.Impact.
import { after } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, Marks, play, playIf } from '../../../core/dotafx'
import { addTicker, sound, soundAtPoint } from '../../../core/effects'
import { flat, scale, sub } from '../../../core/math'
import { push, slow } from '../../../core/status'
import { findTarget, inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { chest, groundPoint } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'
import { napalmBonus } from './sticky_napalm'

const range = 1300
const radius = 400
const impact = 120
const perSecond = 40
const burn = 5
const slowFactor = 0.76
const knock = 250
const speed = 1300
const bottle = dotaFx('particles/units/heroes/hero_batrider/batrider_flamebreak.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const blast = dotaOnly('particles/units/heroes/hero_batrider/batrider_flamebreak_explosion.vpcf')
const burning = new Marks(dotaOnly('particles/units/heroes/hero_batrider/batrider_flamebreak_debuff.vpcf'), 0)
const SOUND = {
  cast: dotaSound('Hero_Batrider.Flamebreak', 'Abrams.Melee.Swing'),
  impact: dotaSound('Hero_Batrider.Flamebreak.Impact', 'Damage.Send.Crit'),
}

export const flamebreak: SimpleSpell = {
  id: 'flamebreak',
  name: 'Flamebreak',
  short: `A cocktail at the crosshair: ${impact} in ${radius}u, flung back, then ${perSecond}/s and a slow for ${burn}s.`,
  cooldown: 11,
  color: '#ff6a00',
  icon: dotaIcon('batrider_flamebreak'),
  anim: 'flamebreak_anim',
  animSeconds: 0.4,
  cast(ctx) {
    const at = groundPoint(ctx, range)
    const from = chest(ctx.pawn, 70)
    const d = sub(at, from)
    const travel = Math.hypot(d.x, d.y) / speed
    const shown = play(bottle, from, { points: { 1: scale({ x: d.x, y: d.y, z: 0 }, 1 / Math.max(travel, 0.05)) } })
    sound(ctx.pawn.entity, SOUND.cast)
    const { player, team } = ctx
    after(travel, () => {
      shown.remove()
      playIf(blast, at, { points: { 3: at, 5: at }, seconds: 2 })
      soundAtPoint(at, SOUND.impact, 2)
      const hit = inRadius(team, at, radius)
      for (const t of hit) {
        hurt(player, t.entity, impact + napalmBonus(t.entity), 'Flamebreak')
        slow(t.entity, burn, slowFactor)
        if (t.kind === 'mob') push(t.entity, scale(flat(sub(t.position, at)), knock / 0.3), 0.3)
      }
      const until = ctx.now + travel + burn
      let next = ctx.now + travel + 1
      addTicker((t) => {
        burning.sweep(t)
        if (t >= until) return false
        for (const u of hit) {
          const v = findTarget(team, u.entity)
          if (v) burning.mark(v.entity, v.position, until)
        }
        if (t < next) return true
        next += 1
        for (const u of hit) if (findTarget(team, u.entity)) hurt(player, u.entity, perSecond, 'Flamebreak burn')
        return true
      })
    })
    return true
  },
}
