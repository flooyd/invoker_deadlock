// Flux: Arc Warden charges the enemy in front of him for 6 s: slowed 35% the
// whole time, and burning for 60 a second while no other enemy stands
// within 225 of it.
//
// Dota's top level: 850 range, 6 s, 60 a second, 35% slow, 225 search
// radius, 16 s cooldown (12 here). The look is Dota's arc_warden_flux_cast
// from his hand to the target (CP1 the target, CP3 him) and
// arc_warden_flux_tgt riding it (CP2 the target), with Flux.Cast and
// Flux.Target.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf } from '../../../core/dotafx'
import { addTicker, sound } from '../../../core/effects'
import { slow } from '../../../core/status'
import { findTarget, inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { pickTarget } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const range = 850
const seconds = 6
const perSecond = 60
const slowFactor = 0.65
const alone = 225
const castFx = dotaFx('particles/units/heroes/hero_arc_warden/arc_warden_flux_cast.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const onTarget = dotaOnly('particles/units/heroes/hero_arc_warden/arc_warden_flux_tgt.vpcf')
const SOUND = {
  cast: dotaSound('Hero_ArcWarden.Flux.Cast', 'Abrams.Melee.Swing'),
  target: dotaSound('Hero_ArcWarden.Flux.Target', ''),
}

export const flux: SimpleSpell = {
  id: 'flux',
  name: 'Flux',
  short: `Charge an enemy for ${seconds}s: a ${Math.round((1 - slowFactor) * 100)}% slow, and ${perSecond}/s while no other enemy is within ${alone}u of it.`,
  cooldown: 12,
  color: '#5a9cff',
  icon: dotaIcon('arc_warden_flux'),
  anim: 'aw_cast1_flux',
  animSeconds: 0.4,
  cast(ctx) {
    const target = pickTarget(ctx, range, 12)
    if (!target) return 'No enemy to charge'
    play(castFx, ctx.pawn.position, { follow: { 1: target.entity, 3: ctx.pawn.entity }, seconds: 1 })
    playIf(onTarget, target.position, { parent: target.entity, follow: { 2: target.entity }, seconds })
    sound(ctx.pawn.entity, SOUND.cast)
    sound(target.entity, SOUND.target)
    const { player, team } = ctx
    const until = ctx.now + seconds
    let next = ctx.now + 0.5
    addTicker((now) => {
      const t = findTarget(team, target.entity)
      if (!t || now >= until) return false
      slow(t.entity, 0.3, slowFactor)
      if (now < next) return true
      next += 0.5
      const lonely = inRadius(team, t.position, alone).every((o) => o.entity === t.entity)
      if (lonely) hurt(player, t.entity, perSecond / 2, 'Flux')
      return true
    })
    return true
  },
}
