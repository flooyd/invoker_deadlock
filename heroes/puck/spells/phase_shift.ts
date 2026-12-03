// Phase Shift: Puck shifts out of the world for a moment: nothing can hurt
// him, and he can't move or act until he shifts back.
import { after } from 'modlock'

import { dotaSound, loopSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { dotaIcon } from '../../../hud/icons'
import type { SimpleSpell } from '../../simple'

const seconds = 1.25
const shift = dotaFx('particles/units/heroes/hero_puck/puck_phase_shift.vpcf', 'particles/abilities/haze/haze_invis_smoke_bomb.vpcf')

export const phaseShift: SimpleSpell = {
  id: 'phase_shift',
  name: 'Phase Shift',
  short: `${seconds}s out of the world: no damage taken.`,
  cooldown: 6,
  color: '#d6c2ff',
  icon: dotaIcon('puck_phase_shift'),
  cast(ctx) {
    const { player, hero } = ctx
    const until = ctx.now + seconds
    hero.state('phase', () => ({ until: 0 })).until = until
    hero.holdAttack(until)
    // freeze: no input and no damage (Modlock's own hold), like Dota's phase.
    player.freeze(true)
    hero.look?.setAlpha(60)
    play(shift, ctx.pawn.position, { parent: ctx.pawn.entity, seconds })
    // The sound is 4.4 s long; it stops as he shifts back.
    const quiet = loopSound(ctx.pawn.entity, dotaSound('Hero_Puck.Phase_Shift', 'VampireBat.Blink.Begin'))
    after(seconds, () => {
      quiet()
      player.freeze(false)
      hero.look?.setAlpha(255)
    })
    return true
  },
  // Belt and braces: hits that land anyway during the shift do nothing.
  incoming(amount, _hit, ctx) {
    return ctx.now < ctx.hero.state('phase', () => ({ until: 0 })).until ? 0 : amount
  },
  died(hero) {
    hero.player.freeze(false)
    hero.look?.setAlpha(255)
  },
}
