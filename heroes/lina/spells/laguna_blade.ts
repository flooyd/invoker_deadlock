// Laguna Blade: Lina throws a bolt of lightning from her hand at the enemy
// under the crosshair; a quarter of a second later it takes 690.
//
// Dota's top level: 750 range, 0.25 s delay, 690 magical damage, 50 s
// cooldown; the same here. The look is Dota's: lina_spell_laguna_blade from
// her hand (CP0, on attach_attack1) to the target's chest (CP1), with
// Ability.LagunaBlade and Ability.LagunaBladeImpact. A hit adds a Fiery Soul
// stack.
import { after } from 'modlock'

import { HandPoints } from '../../../core/attack'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import { chest, handOf, pickTarget } from '../../common'
import type { HeroRuntime, SimpleSpell } from '../../simple'
import { stoke } from './fiery_soul'

const range = 750
const delay = 0.25
const damage = 690
const blade = dotaFx('particles/units/heroes/hero_lina/lina_spell_laguna_blade.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const SOUND = {
  cast: dotaSound('Ability.LagunaBlade', 'Inferno.Incend.Cast', 'ult'),
  impact: dotaSound('Ability.LagunaBladeImpact', 'Inferno.Incend.Hit', 'ult'),
}

/**
 * linaHand keeps a marker on Lina's casting hand (attach_attack1), synced every
 * frame: a marker reads its attachment's position only after the frame it was
 * made, so a cast can't make its own.
 */
function linaHand(hero: HeroRuntime): HandPoints {
  return hero.state('lina_hand', () => new HandPoints(['attach_attack1']))
}

export const lagunaBlade: SimpleSpell = {
  id: 'laguna_blade',
  name: 'Laguna Blade',
  short: `A bolt of lightning at the enemy under the crosshair: ${damage} dmg.`,
  cooldown: 50,
  color: '#ff4a1a',
  icon: dotaIcon('lina_laguna_blade'),
  anim: 'laguna_blade_anim',
  animSeconds: 0.7,
  cast(ctx) {
    const target = pickTarget(ctx, range, 12)
    if (!target) return 'No enemy for Laguna Blade'
    const { player, team, hero } = ctx
    const hand = linaHand(hero).entity(0)
    play(blade, linaHand(hero).position(0) ?? handOf(ctx), {
      ...(hand !== undefined ? { parent: hand } : {}),
      points: { 1: chest(target) },
      seconds: 1.5,
    })
    sound(ctx.pawn.entity, SOUND.cast)
    after(delay, () => {
      if (!findTarget(team, target.entity)) return
      hurt(player, target.entity, damage, 'Laguna Blade')
      sound(target.entity, SOUND.impact)
      stoke(hero)
    })
    return true
  },
  frame(ctx) {
    linaHand(ctx.hero).sync(ctx.hero.look)
  },
  dispose(hero) {
    linaHand(hero).clear()
  },
}
