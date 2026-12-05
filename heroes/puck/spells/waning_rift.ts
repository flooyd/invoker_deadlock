// Waning Rift: Puck blinks a short way toward the crosshair and a burst of
// fairy dust damages and silences enemies around where it lands. Dota's top
// level: 350 blink, 400 radius, 240 damage, 3.5 s silence, 12 s cooldown.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { silence, slow } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import { groundPoint } from '../../common'
import type { SimpleSpell } from '../../simple'

const blink = 350
const radius = 400
const damage = 240
const silenceSeconds = 3.5
const rift = dotaFx('particles/units/heroes/hero_puck/puck_waning_rift.vpcf', 'particles/abilities/haze/haze_invis_smoke_bomb.vpcf')

export const waningRift: SimpleSpell = {
  id: 'waning_rift',
  name: 'Waning Rift',
  short: `Blink up to ${blink}u; ${damage} dmg and ${silenceSeconds}s silence in ${radius}u.`,
  cooldown: 12,
  color: '#e6a3ff',
  icon: dotaIcon('puck_waning_rift'),
  anim: 'cast2_rift_anim',
  animSeconds: 0.5,
  cast(ctx) {
    const to = groundPoint(ctx, blink)
    ctx.player.teleport(to, ctx.pawn.eyeAngles)
    play(rift, to, { points: { 1: { x: radius, y: radius, z: radius } }, seconds: 2 })
    sound(ctx.pawn.entity, dotaSound('Hero_Puck.Waning_Rift', 'Haze.Smoke.Bomb.Cast'))
    for (const t of inRadius(ctx.team, to, radius)) {
      hurt(ctx.player, t.entity, damage, 'Waning Rift')
      silence(t.entity, silenceSeconds)
      // Creeps don't cast: the rift dazes them a moment instead.
      if (t.kind !== 'hero') slow(t.entity, silenceSeconds, 0.5)
    }
    return true
  },
}
