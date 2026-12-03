// Nightmare: Bane puts the enemy in front of him to sleep for up to 6 s. It
// stands helpless, and wakes the moment anyone but Bane hurts it.
//
// Dota's top level: 700 range, 6 s, 16 s cooldown. Dota's sleeper walks
// slowly in Bane's direction unless alt-cast; here it stands still (the
// alt-cast). Bane's own blows and spells don't wake it, as in Dota (they
// call `baneTouched`). The look is Dota's bane_nightmare on the sleeper,
// with Nightmare, Nightmare.Loop and Nightmare.End.
import { now } from '../../../core/clock'
import { dotaSound, loopSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { addTicker, sound } from '../../../core/effects'
import { stun } from '../../../core/status'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { pickTarget, vitals } from '../../common'
import type { SimpleSpell } from '../../simple'

const range = 700
const seconds = 6
const dream = dotaFx('particles/units/heroes/hero_bane/bane_nightmare.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Bane.Nightmare', 'Abrams.Melee.Swing'),
  loop: dotaSound('Hero_Bane.Nightmare.Loop', ''),
  end: dotaSound('Hero_Bane.Nightmare.End', ''),
}

/** touched is when Bane last hurt each unit: his own harm doesn't wake a sleeper. */
const touched = new Map<number, number>()

/** baneTouched records that Bane is hurting entity now. */
export function baneTouched(entity: number): void {
  touched.set(entity, now())
}

export const nightmare: SimpleSpell = {
  id: 'nightmare',
  name: 'Nightmare',
  short: `Put the enemy in front to sleep for up to ${seconds}s; damage from anyone but you wakes it.`,
  cooldown: 16,
  color: '#7b3fa0',
  icon: dotaIcon('bane_nightmare'),
  anim: 'nightmare_anim',
  animSeconds: 0.4,
  cast(ctx) {
    const target = pickTarget(ctx, range, 15)
    if (!target) return 'No enemy to put to sleep'
    const shown = play(dream, target.position, { parent: target.entity, points: { 1: target.position }, seconds })
    sound(ctx.pawn.entity, SOUND.cast)
    const quiet = loopSound(target.entity, SOUND.loop)
    const until = ctx.now + seconds
    let health = vitals(target.entity)?.health ?? 0
    const team = ctx.team
    const wake = () => {
      shown.remove()
      quiet()
      sound(target.entity, SOUND.end)
      // A short stun to end on: the sleep's own stun runs out within a tick.
      stun(target.entity, 0.05)
    }
    addTicker((t) => {
      const u = findTarget(team, target.entity)
      if (!u || t >= until) {
        wake()
        return false
      }
      const h = vitals(u.entity)?.health ?? health
      if (h < health - 0.5 && t - (touched.get(u.entity) ?? -1) > 0.15) {
        wake()
        return false
      }
      health = h
      stun(u.entity, 0.15)
      return true
    })
    return true
  },
  attackHit(target) {
    baneTouched(target.entity)
  },
}
