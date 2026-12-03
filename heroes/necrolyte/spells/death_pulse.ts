// Death Pulse: a wave of death rolls off Necrophos. A skull flies to every
// enemy around him and hurts it; a green wisp flies to every allied hero
// (Necrophos too) and heals it. Ghost Shroud amplifies the heal.
//
// Dota's top level: 500 radius, 5 s cooldown, 130 heal; the damage (Dota's
// 100/150/200/250, removed from the tooltip since) is raised to the mod's
// spell scale. The projectiles are Dota's own: necrolyte_pulse_enemy and
// necrolyte_pulse_friend fly from CP0 to CP1 (the target) at CP2.x (their
// MaxVelocity override), and the hit lands when they get there.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { findTarget, inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { after } from 'modlock'
import { hurt } from '../../spell'
import { alliedHeroes, chest } from '../../common'
import type { SimpleSpell } from '../../simple'
import { healAmplify } from './ghost_shroud'

const radius = 550
const damage = 250
const heal = 130
/** speed is the pulses' flight, Dota's 400 x the mod's projectile pace. */
const speed = 1200
const enemyPulse = dotaFx('particles/units/heroes/hero_necrolyte/necrolyte_pulse_enemy.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const friendPulse = dotaFx('particles/units/heroes/hero_necrolyte/necrolyte_pulse_friend.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const castSound = dotaSound('Hero_Necrolyte.DeathPulse', 'Damage.Receive.Poison')

export const deathPulse: SimpleSpell = {
  id: 'death_pulse',
  name: 'Death Pulse',
  short: `${damage} dmg to enemies and ${heal} heal to allied heroes in ${radius}u.`,
  cooldown: 5,
  color: '#7bd37b',
  icon: dotaIcon('necrolyte_death_pulse'),
  anim: 'cast_wave_anim',
  animSeconds: 0.6,
  cast(ctx) {
    const from = chest(ctx.pawn, 60)
    const { player, team } = ctx
    sound(ctx.pawn.entity, castSound)
    for (const t of inRadius(team, ctx.pawn.position, radius)) {
      const travel = Math.hypot(t.position.x - from.x, t.position.y - from.y) / speed
      const shown = play(enemyPulse, from, { follow: { 1: t.entity }, points: { 2: { x: speed, y: 0, z: 0 } } })
      after(travel, () => {
        shown.remove()
        if (findTarget(team, t.entity)) hurt(player, t.entity, damage, 'Death Pulse')
      })
    }
    const amp = healAmplify(ctx.hero)
    for (const a of alliedHeroes(team, ctx.pawn.position, radius)) {
      const self = a.entity === ctx.pawn.entity
      const travel = self ? 0.15 : Math.hypot(a.position.x - from.x, a.position.y - from.y) / speed
      const shown = self ? undefined : play(friendPulse, from, { follow: { 1: a.entity }, points: { 2: { x: speed, y: 0, z: 0 } } })
      after(travel, () => {
        shown?.remove()
        a.player.heal(heal * amp)
      })
    }
    return true
  },
}
