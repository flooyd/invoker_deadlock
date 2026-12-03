// Alacrity (WWE): your attacks come faster and hit harder for a while.
// Fire rate borrows Wraith's Rapid Fire modifier (an ability-scoped modifier,
// named "<ability>/<modifier>"); bonus damage is applied by Invoker's
// outgoing() hook while state.alacrityUntil holds. If the game refuses the
// borrowed modifier the damage bonus still works and the log says so.
//
// Dota's own effects ride the hero: the surge (invoker_alacrity) and the icon
// over his head (invoker_alacrity_buff, Dota's alacrity model).
import { play, playIf } from '../../../core/dotafx'
import { fx, sound, warnOnce } from '../../../core/effects'
import type { InvokerSpell } from '../context'
import { DOTA, FX, SOUND } from '../fx'
import { dotaIcon } from '../../../hud/icons'

const duration = 9
export const alacrityDamageBonus = 0.4
const rapidFire = 'citadel_ability_wraith_rapidfire/modifier_rapidfire'
/** overhead is how far above his feet the buff icon floats (he stands about 100 tall). */
const overhead = 125

export const alacrity: InvokerSpell = {
  id: 'alacrity',
  icon: dotaIcon('invoker_alacrity'),
  name: 'Alacrity',
  short: `Attacks come faster and deal +${alacrityDamageBonus * 100}% damage for ${duration}s.`,
  cooldown: 18,
  anim: 'alacrity_anim',
  animSeconds: 0.6,
  color: '#ff7ad9',
  cast(ctx) {
    ctx.state.alacrityUntil = ctx.now + duration
    if (!ctx.player.giveModifier(rapidFire, duration)) {
      warnOnce(`${rapidFire} refused; Alacrity gives bonus damage only`)
    }
    const at = ctx.pawn.position
    const parent = ctx.pawn.entity
    if (DOTA.alacrity) {
      play(DOTA.alacrity, at, { parent, seconds: duration })
      playIf(DOTA.alacrityBuff, { ...at, z: at.z + overhead }, { parent, seconds: duration })
    } else {
      fx(FX.alacrity, at, duration, { parent })
    }
    sound(parent, SOUND.alacrity)
    return true
  },
}
