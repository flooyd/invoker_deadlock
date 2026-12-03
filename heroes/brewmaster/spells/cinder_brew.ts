// Cinder Brew: Brewmaster hurls a keg of explosive brew at the crosshair. It
// splashes over everyone nearby: they're slowed and soaked, and the brew
// burns them for a few seconds. Dota's top level: 950 range, a 950/s barrel,
// 130 on impact, 300 burn over 5 s, 36% slow in 400, 13 s cooldown. The
// throw plays Barrel.Cast and the landing CinderBrew.Target (it used to play
// the landing sound as he threw).
import { after } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { addTicker, sound, soundAtPoint } from '../../../core/effects'
import { slow } from '../../../core/status'
import { findTarget, inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import { groundPoint, handOf } from '../../common'
import type { SimpleSpell } from '../../simple'

const range = 950
const radius = 400
const flySpeed = 950
const splash = 130
const burnSeconds = 5
const burnPerSecond = 60
const slowFactor = 1 - 0.36
const throwSound = dotaSound('Hero_Brewmaster.Barrel.Cast', 'Punkgoat.Blasted.Bottle.Smash')
const landSound = dotaSound('Hero_Brewmaster.CinderBrew.Target', 'Punkgoat.Blasted.Bottle.Smash')
const throwFx = dotaFx('particles/units/heroes/hero_brewmaster/brewmaster_cinder_brew_cast.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const pool = dotaFx('particles/units/heroes/hero_brewmaster/brewmaster_cinder_brew_aoe.vpcf', 'particles/abilities/inferno/inferno_incendiary_ground_fire.vpcf')
const soaked = dotaFx('particles/units/heroes/hero_brewmaster/brewmaster_cinder_brew_debuff.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')

export const cinderBrew: SimpleSpell = {
  id: 'cinder_brew',
  name: 'Cinder Brew',
  short: `Keg at the crosshair: ${splash} dmg + ${burnPerSecond}/s for ${burnSeconds}s and a slow in ${radius}u.`,
  cooldown: 13,
  color: '#d98a3a',
  icon: dotaIcon('brewmaster_cinder_brew'),
  anim: 'Drunken_Haze_anim',
  animSeconds: 0.6,
  cast(ctx) {
    const to = groundPoint(ctx, range)
    const from = handOf(ctx)
    const flight = Math.hypot(to.x - from.x, to.y - from.y) / flySpeed
    play(throwFx, from, { points: { 1: to }, seconds: flight + 0.3 })
    sound(ctx.pawn.entity, throwSound)
    const { player, team } = ctx
    after(flight, () => {
      play(pool, to, { points: { 1: { x: radius, y: radius, z: radius } }, seconds: 3 })
      soundAtPoint(to, landSound)
      const soakedNow = inRadius(team, to, radius)
      for (const t of soakedNow) {
        hurt(player, t.entity, splash, 'Cinder Brew')
        slow(t.entity, burnSeconds, slowFactor)
        play(soaked, t.position, { parent: t.entity, points: { 1: t.position }, seconds: burnSeconds })
      }
      // The brew burns: damage each half second while it lasts.
      let left = burnSeconds
      let tick = 0
      addTicker((_now, dt) => {
        left -= dt
        tick += dt
        if (tick >= 0.5) {
          tick -= 0.5
          for (const t of soakedNow) if (findTarget(team, t.entity)) hurt(player, t.entity, burnPerSecond * 0.5, 'Cinder Brew burn')
        }
        return left > 0
      })
    })
    return true
  },
}
