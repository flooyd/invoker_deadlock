// Fiend's Grip: Bane channels for up to 5.75 s on the enemy in front of him.
// It is held helpless the whole time and takes 150 a second.
//
// Dota's top level: 625 range, 5.75 s, 150 a second (every 0.5 s), 5% of
// max mana drained a second (no mana here), 95 s cooldown (70 here). The
// look is Dota's bane_fiends_grip on the gripped unit (CP2 it) while Bane
// loops fiends_grip_loop_anim, with FiendsGrip.Cast and FiendsGrip.
import { dotaSound, loopSound } from '../../../core/dotasound'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { stun } from '../../../core/status'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { pickTarget } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'
import { baneTouched } from './nightmare'

const range = 625
const seconds = 5.75
const perSecond = 150
const every = 0.5
const grip = dotaFx('particles/units/heroes/hero_bane/bane_fiends_grip.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Bane.FiendsGrip.Cast', 'Abrams.Melee.Swing', 'ult'),
  loop: dotaSound('Hero_Bane.FiendsGrip', '', 'ult'),
}

export const fiendsGrip: SimpleSpell = {
  id: 'fiends_grip',
  name: "Fiend's Grip",
  short: `Channel up to ${seconds}s on the enemy in front: it can't act and takes ${perSecond}/s.`,
  cooldown: 70,
  color: '#5a2a80',
  icon: dotaIcon('bane_fiends_grip'),
  anim: 'fiends_grip_cast_anim',
  animSeconds: 0.3,
  cast(ctx) {
    const target = pickTarget(ctx, range, 15)
    if (!target) return 'No enemy to grip'
    const { player, team } = ctx
    let shown: Played | undefined = play(grip, target.position, { parent: target.entity, follow: { 2: target.entity } })
    sound(ctx.pawn.entity, SOUND.cast)
    const quiet = loopSound(target.entity, SOUND.loop)
    let next = ctx.now + every
    stun(target.entity, every + 0.1)
    ctx.hero.channel({
      id: 'fiends_grip',
      seconds,
      anim: 'fiends_grip_loop_anim',
      tick(c) {
        const t = findTarget(team, target.entity)
        if (!t) {
          c.hero.stopChannel(true)
          return
        }
        stun(t.entity, 0.2)
        if (c.now < next) return
        next += every
        baneTouched(t.entity)
        hurt(player, t.entity, perSecond * every, "Fiend's Grip")
      },
      end() {
        shown?.remove()
        shown = undefined
        quiet()
      },
    })
    return true
  },
}
