// Penitence: Chen sends a holy bolt at the enemy under the crosshair: 240
// damage, and for 8 s it repents: slowed 30%, and Chen's blows on it land
// 40% harder.
//
// Dota's top level: 800 range, 240 damage, 30% slow, 8 s, allies attack it
// 80 attack speed faster, 11 s cooldown. The mod can't change other
// players' attack speed, so the bonus is Chen's own, as +40% damage on his
// blows (about what +80 attack speed adds to his pace). The look is Dota's
// chen_penitence_proj flying to it (core/homing), chen_penitence where it
// lands and chen_penitence_debuff on it, with PenitenceCast and
// PenitenceImpact.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, Marks, playIf } from '../../../core/dotafx'
import { now } from '../../../core/clock'
import { sound } from '../../../core/effects'
import { homing } from '../../../core/homing'
import { slow } from '../../../core/status'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { handOf, pickTarget } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const range = 800
const damage = 240
const seconds = 8
const slowFactor = 0.7
const amp = 1.4
const speed = 1400
const bolt = dotaFx('particles/units/heroes/hero_chen/chen_penitence_proj.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const impact = dotaOnly('particles/units/heroes/hero_chen/chen_penitence.vpcf')
const repenting = new Marks(dotaOnly('particles/units/heroes/hero_chen/chen_penitence_debuff.vpcf'), 0)
const SOUND = {
  cast: dotaSound('Hero_Chen.PenitenceCast', 'Abrams.Melee.Swing'),
  impact: dotaSound('Hero_Chen.PenitenceImpact', 'Damage.Send.Crit'),
}
const penitent = new Map<number, number>()

export const penitence: SimpleSpell = {
  id: 'penitence',
  name: 'Penitence',
  short: `A holy bolt at an enemy: ${damage}, and for ${seconds}s it is slowed ${Math.round((1 - slowFactor) * 100)}% and takes ${Math.round((amp - 1) * 100)}% more from your blows.`,
  cooldown: 11,
  color: '#f0e68c',
  icon: dotaIcon('chen_penitence'),
  anim: 'cast1_penitence_anim',
  animSeconds: 0.4,
  cast(ctx) {
    const target = pickTarget(ctx, range, 15)
    if (!target) return 'No enemy in range'
    const { player, team } = ctx
    sound(ctx.pawn.entity, SOUND.cast)
    homing({
      fx: bolt,
      from: handOf(ctx),
      target: target.entity,
      team,
      speed,
      arrive(at, alive) {
        if (!alive) return
        const t = now()
        const where = findTarget(team, target.entity)?.position ?? at
        playIf(impact, where, { parent: target.entity, seconds: 1.5 })
        sound(target.entity, SOUND.impact)
        hurt(player, target.entity, damage, 'Penitence')
        slow(target.entity, seconds, slowFactor)
        penitent.set(target.entity, t + seconds)
        repenting.mark(target.entity, where, t + seconds)
      },
    })
    return true
  },
  modifyAttack(amount, target) {
    return now() < (penitent.get(target.entity) ?? 0) ? amount * amp : amount
  },
  frame(ctx) {
    repenting.sweep(ctx.now)
    for (const [e, until] of penitent) if (ctx.now >= until) penitent.delete(e)
  },
  dispose() {
    repenting.clear()
    penitent.clear()
  },
}
