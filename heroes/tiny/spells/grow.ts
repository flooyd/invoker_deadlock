// Grow (passive): Tiny is fully grown, as at Grow's last level in Dota (the
// mod has no levels; every hero uses its abilities' top values). That's his
// biggest model (tiny_04), +180 attack damage, slower swings, +15 armor
// (blows hurt him less) and +350 Toss damage.
import { dotaIcon } from '../../../hud/icons'
import type { SimpleSpell } from '../../simple'

export const growDamage = 180
export const growTossDamage = 350
/** attackSpeed is Dota's -35 attack speed on a base of ~135. */
const attackSpeed = 0.75
/** armor: Dota's +15 armor takes about a fifth off physical blows. */
const armorFactor = 0.8

export const grow: SimpleSpell = {
  id: 'grow',
  name: 'Grow',
  short: `Passive, fully grown: +${growDamage} attack damage, slower swings, ${Math.round((1 - armorFactor) * 100)}% less damage taken, +${growTossDamage} Toss damage.`,
  cooldown: 0,
  color: '#a0b4c0',
  icon: dotaIcon('tiny_grow'),
  passive: true,
  cast: () => 'Grow is passive: Tiny is fully grown',
  frame(ctx) {
    ctx.hero.setAttackSpeed(attackSpeed)
  },
  modifyAttack(amount) {
    return amount + growDamage
  },
  incoming(amount) {
    return amount * armorFactor
  },
}
