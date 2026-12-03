// Retaliate (passive): Centaur hits back at whoever hurts him: each blow he
// takes returns 45 + 35% of his strength to the attacker.
//
// Dota's top level: 45 + 35% strength (80 at the mod's 100 strength) on
// every attack he takes. The game can't tell attacks from spells, so every
// hit from an enemy returns, at most once every 0.2 s per attacker (a
// spell's ticks don't each return). The look is Dota's centaur_return from
// him to the attacker (CP1), with Retaliate.Target.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'
import { strength } from './strength'

const damage = 45 + 0.35 * strength
const gap = 0.2
const thorns = dotaFx('particles/units/heroes/hero_centaur/centaur_return.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const returnSound = dotaSound('Hero_Centaur.Retaliate.Target', 'Damage.Send.Crit')
const lastReturn = new Map<number, number>()

export const retaliate: SimpleSpell = {
  id: 'retaliate',
  name: 'Retaliate',
  short: `Passive: every blow you take returns ${Math.round(damage)} to the attacker.`,
  cooldown: 0,
  passive: true,
  color: '#cd853f',
  icon: dotaIcon('centaur_return'),
  cast() {
    return 'Retaliate is passive'
  },
  incoming(amount, hit, ctx) {
    const foe = hit.attacker ? findTarget(ctx.team, hit.attacker) : undefined
    if (!foe || amount <= 0) return amount
    if (ctx.now < (lastReturn.get(foe.entity) ?? 0) + gap) return amount
    lastReturn.set(foe.entity, ctx.now)
    play(thorns, ctx.pawn.position, { parent: ctx.pawn.entity, points: { 1: foe.position }, seconds: 1 })
    sound(foe.entity, returnSound)
    hurt(ctx.player, foe.entity, damage, 'Retaliate')
    return amount
  },
  dispose() {
    lastReturn.clear()
  },
}
