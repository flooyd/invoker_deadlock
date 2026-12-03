// Enfeeble: Bane saps the enemy in front of him for 9 s: 30 damage a second,
// and its blows on Bane land 70% weaker.
//
// Dota's top level: 1000 range, 9 s, 30 a second, -70% attack damage and
// -30% cast range, 7 s cooldown (10 here). The mod can't weaken a unit's
// attack, and only hears blows on Bane himself, so the 70% comes off what it
// does to him. The look is Dota's bane_enfeeble on the target, with
// Enfeeble.Cast and Enfeeble.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, Marks } from '../../../core/dotafx'
import { addTicker, sound } from '../../../core/effects'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { pickTarget } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'
import { baneTouched } from './nightmare'

const range = 1000
const seconds = 9
const perSecond = 30
const weaker = 0.3
const sapped = new Marks(dotaFx('particles/units/heroes/hero_bane/bane_enfeeble.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'), 0)
const SOUND = {
  cast: dotaSound('Hero_Bane.Enfeeble.Cast', 'Abrams.Melee.Swing'),
  hit: dotaSound('Hero_Bane.Enfeeble', ''),
}

/** weakUntil is when each enfeebled unit gets its strength back. */
const weakUntil = new Map<number, number>()

export const enfeeble: SimpleSpell = {
  id: 'enfeeble',
  name: 'Enfeeble',
  short: `The enemy in front takes ${perSecond}/s for ${seconds}s, and its blows on you are ${Math.round((1 - weaker) * 100)}% weaker.`,
  cooldown: 10,
  color: '#8a5ab0',
  icon: dotaIcon('bane_enfeeble'),
  anim: 'enfeeble_anim',
  animSeconds: 0.4,
  cast(ctx) {
    const target = pickTarget(ctx, range, 15)
    if (!target) return 'No enemy to enfeeble'
    const until = ctx.now + seconds
    weakUntil.set(target.entity, until)
    sapped.mark(target.entity, target.position, until)
    sound(ctx.pawn.entity, SOUND.cast)
    sound(target.entity, SOUND.hit)
    const { player, team } = ctx
    let next = ctx.now + 1
    addTicker((t) => {
      sapped.sweep(t)
      const u = findTarget(team, target.entity)
      if (!u || t >= until) return false
      if (t < next) return true
      next += 1
      baneTouched(u.entity)
      hurt(player, u.entity, perSecond, 'Enfeeble')
      return true
    })
    return true
  },
  incoming(amount, hit, ctx) {
    return hit.attacker && ctx.now < (weakUntil.get(hit.attacker) ?? 0) ? amount * weaker : amount
  },
}
