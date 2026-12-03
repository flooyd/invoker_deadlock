// Battle Hunger: Axe enrages the enemy in front of him. For 12 s it burns
// for 30 a second and is slowed 25%.
//
// Dota's top level: 900 range, 12 s, 24 damage a second, 25% slow while the
// target faces away from Axe, 5 s cooldown (8 here); the hunger also ends
// early when the target kills a unit. The mod can't see which way a mob
// faces or what it kills, so the slow holds the whole time and the burn runs
// its full length (a little more damage a second to keep it Axe-like at a
// shooter's pace). The look is Dota's axe_battle_hunger riding the target,
// with Hero_Axe.Battle_Hunger.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, Marks } from '../../../core/dotafx'
import { addTicker, sound } from '../../../core/effects'
import { slow } from '../../../core/status'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { pickTarget } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const range = 900
const seconds = 12
const perSecond = 30
const slowFactor = 0.75
const hunger = new Marks(dotaFx('particles/units/heroes/hero_axe/axe_battle_hunger.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'), 0)
const hungerSound = dotaSound('Hero_Axe.Battle_Hunger', 'Abrams.Melee.Swing')

export const battleHunger: SimpleSpell = {
  id: 'battle_hunger',
  name: 'Battle Hunger',
  short: `Enrage an enemy: ${perSecond} damage a second and a ${Math.round((1 - slowFactor) * 100)}% slow for ${seconds}s.`,
  cooldown: 8,
  color: '#e0602a',
  icon: dotaIcon('axe_battle_hunger'),
  anim: 'battle_hunger',
  animSeconds: 0.4,
  cast(ctx) {
    const target = pickTarget(ctx, range, 12)
    if (!target) return 'No enemy to enrage'
    const { player, team } = ctx
    const until = ctx.now + seconds
    hunger.mark(target.entity, target.position, until)
    sound(target.entity, hungerSound)
    let next = ctx.now + 0.5
    addTicker((now) => {
      const t = findTarget(team, target.entity)
      if (!t || now >= until) return false
      slow(t.entity, 0.3, slowFactor)
      if (now >= next) {
        next += 0.5
        hurt(player, t.entity, perSecond / 2, 'Battle Hunger')
      }
      return true
    })
    return true
  },
}
