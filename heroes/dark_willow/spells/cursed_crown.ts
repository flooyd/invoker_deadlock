// Cursed Crown: Dark Willow crowns the enemy under the crosshair with an old
// fae curse. Four seconds later it bursts: that enemy and every enemy within
// 360 of it are stunned for 2.4 s.
//
// Dota's top level: unit target, 700 range, 0.2 s cast point, 4 s delay,
// 2.4 s stun in 360, no damage, 11 s cooldown (the same here). The crown
// follows its bearer and bursts where it stands; if it dies first, the
// crown bursts where it fell. The look is Dota's: dark_willow_ley_cast from
// her hand to the target (CP1), dark_willow_leyconduit_start on the bearer
// while it ticks (CP3/CP4 on it), dark_willow_leyconduit_marker as it bursts
// (CP2.x the radius), with Ley.Cast and Ley.Stun.
import { after, type Vector } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf } from '../../../core/dotafx'
import { sound, soundAtPoint } from '../../../core/effects'
import { stun } from '../../../core/status'
import { findTarget, inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { chest, handOf, pickTarget } from '../../common'
import type { SimpleSpell } from '../../simple'

const range = 700
const castPoint = 0.2
const delay = 4
const stunSeconds = 2.4
const radius = 360
const curse = dotaFx('particles/units/heroes/hero_dark_willow/dark_willow_ley_cast.vpcf', 'particles/abilities/gigawatt/gigawatt_lightning_ball_zap.vpcf')
const crown = dotaOnly('particles/units/heroes/hero_dark_willow/dark_willow_leyconduit_start.vpcf')
const blast = dotaOnly('particles/units/heroes/hero_dark_willow/dark_willow_leyconduit_marker.vpcf')
const SOUND = {
  cast: dotaSound('Hero_DarkWillow.Ley.Cast', 'Abrams.Melee.Swing'),
  stun: dotaSound('Hero_DarkWillow.Ley.Stun', 'Damage.Send.Crit'),
}

export const cursedCrown: SimpleSpell = {
  id: 'cursed_crown',
  name: 'Cursed Crown',
  short: `Curse the enemy at the crosshair (${range}u): after ${delay}s it and every enemy within ${radius}u are stunned ${stunSeconds}s.`,
  cooldown: 11,
  color: '#b06bff',
  icon: dotaIcon('dark_willow_cursed_crown'),
  anim: 'cast3_cursed_crown',
  animSeconds: 0.6,
  cast(ctx) {
    const target = pickTarget(ctx, range, 12)
    if (!target) return 'No enemy for Cursed Crown'
    const { team } = ctx
    const from = handOf(ctx)
    sound(ctx.pawn.entity, SOUND.cast)
    after(castPoint, () => {
      play(curse, from, { points: { 1: chest(target) }, seconds: 1.2 })
      let last: Vector = target.position
      playIf(crown, target.position, { parent: target.entity, follow: { 3: target.entity, 4: target.entity }, seconds: delay })
      // Where the bearer stands, kept up so the burst lands there even if it dies.
      const track = (left: number): void => {
        const t = findTarget(team, target.entity)
        if (t) last = t.position
        if (left > 0) after(0.25, () => track(left - 0.25))
      }
      track(delay)
      after(delay, () => {
        const at = findTarget(team, target.entity)?.position ?? last
        playIf(blast, at, { points: { 2: { x: radius, y: 0, z: 0 } }, seconds: 2 })
        soundAtPoint(at, SOUND.stun, 3)
        for (const t of inRadius(team, at, radius)) stun(t.entity, stunSeconds)
      })
    })
    return true
  },
}
