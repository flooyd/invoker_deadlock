// Ghost Walk (QQW): turn invisible to enemies and chill everything near you.
// Attacking or casting another spell ends it early (index.ts).
//
// Dota's own effects: the burst as he vanishes (invoker_ghost_walk) and the
// frost on every enemy his aura slows (invoker_ghost_walk_debuff).
import { holdModifierState } from 'modlock'

import { Marks, play } from '../../../core/dotafx'
import { addTicker, fx, sound } from '../../../core/effects'
import { slow } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import type { InvokerSpell } from '../context'
import { DOTA, FX, SOUND } from '../fx'
import { dotaIcon } from '../../../hud/icons'

const duration = 12
const auraRadius = 425
const auraSlow = 0.55
const pulse = 0.5
/** slowSeconds outlasts a pulse, so the slow and its frost hold between pulses. */
const slowSeconds = 0.7

export const ghostWalk: InvokerSpell = {
  id: 'ghost_walk',
  icon: dotaIcon('invoker_ghost_walk'),
  name: 'Ghost Walk',
  short: `Invisible ${duration}s; enemies within ${auraRadius}u are slowed. Attacking breaks it.`,
  cooldown: 28,
  anim: 'ghost_walk_anim',
  animSeconds: 0.5,
  color: '#9bb8ff',
  cast(ctx) {
    const { player, state } = ctx
    const entity = ctx.pawn.entity
    state.ghostUntil = ctx.now + duration
    holdModifierState(entity, 'MODIFIER_STATE_INVISIBLE_TO_ENEMY', true)
    if (DOTA.ghostWalk) play(DOTA.ghostWalk, ctx.pawn.position, { seconds: 3 })
    else fx(FX.ghostCast, ctx.pawn.position, 3)
    sound(entity, SOUND.ghost)
    // The slow aura, twice a second, until the walk ends.
    const chilled = new Marks(DOTA.ghostDebuff)
    let nextPulse = 0
    addTicker((now) => {
      const pawn = player.pawn()
      if (!pawn || pawn.entity !== entity || pawn.health <= 0 || now >= state.ghostUntil) {
        holdModifierState(entity, 'MODIFIER_STATE_INVISIBLE_TO_ENEMY', false)
        if (state.ghostUntil > now) state.ghostUntil = 0
        chilled.clear()
        return false
      }
      if (now >= nextPulse) {
        nextPulse = now + pulse
        for (const t of inRadius(ctx.team, pawn.position, auraRadius)) {
          slow(t.entity, slowSeconds, auraSlow)
          chilled.mark(t.entity, t.position, now + slowSeconds)
        }
        chilled.sweep(now)
      }
      return true
    })
    return true
  },
}
