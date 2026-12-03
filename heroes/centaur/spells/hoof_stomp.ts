// Hoof Stomp: Centaur rears up for half a second, then slams the ground:
// every enemy within 325 takes 280 damage and is stunned 2.2 s. He can't
// attack during the windup but can move.
//
// Dota's top level: 325 radius, 280 damage, 2.2 s stun, 0.5 s windup with
// Centaur disarmed, 12 s cooldown. The stomp lands where he stands when it
// comes down. The look is Dota's centaur_warstomp (CP1.x the radius), with
// HoofStomp.
import { after } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { stun } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const radius = 325
const damage = 280
const stunSeconds = 2.2
const windup = 0.5
const stomp = dotaFx('particles/units/heroes/hero_centaur/centaur_warstomp.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const stompSound = dotaSound('Hero_Centaur.HoofStomp', 'Abrams.Melee.Swing')

export const hoofStomp: SimpleSpell = {
  id: 'hoof_stomp',
  name: 'Hoof Stomp',
  short: `After ${windup}s, stomp: ${damage} and a ${stunSeconds}s stun to all within ${radius}u.`,
  cooldown: 12,
  color: '#a0522d',
  icon: dotaIcon('centaur_hoof_stomp'),
  anim: 'cast_hoofstomp',
  animSeconds: 0.8,
  cast(ctx) {
    const { player, team } = ctx
    ctx.hero.holdAttack(ctx.now + windup)
    after(windup, () => {
      const pawn = player.pawn()
      if (!pawn || pawn.health <= 0) return
      play(stomp, pawn.position, { points: { 1: { x: radius, y: radius, z: radius } }, seconds: 2 })
      sound(pawn.entity, stompSound)
      for (const t of inRadius(team, pawn.position, radius)) {
        hurt(player, t.entity, damage, 'Hoof Stomp')
        stun(t.entity, stunSeconds)
      }
    })
    return true
  },
}
