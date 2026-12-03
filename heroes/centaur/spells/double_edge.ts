// Double Edge: Centaur strikes the enemy in front of him with all his might:
// it and everyone within 190 of it take 330 + 135% of his strength, and so
// does he. He can't die from it.
//
// Dota's top level: 175 cast range, 330 + 135% strength (465 at the mod's
// 100 strength), 190 radius, the same to himself, 4 s cooldown (3.5 in
// Dota). Range 300 here, a melee shooter's reach. The look is Dota's
// centaur_double_edge on the target (CP4 his place, CP5 the target), with
// DoubleEdge.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurtSelf, pickTarget } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'
import { strength } from './strength'

const range = 300
const radius = 190
const damage = 330 + 1.35 * strength
const edge = dotaFx('particles/units/heroes/hero_centaur/centaur_double_edge.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const edgeSound = dotaSound('Hero_Centaur.DoubleEdge', 'Damage.Send.Crit')

export const doubleEdge: SimpleSpell = {
  id: 'double_edge',
  name: 'Double Edge',
  short: `A mighty blow: ${Math.round(damage)} to the enemy in front and all within ${radius}u of it, and to yourself (never fatal).`,
  cooldown: 4,
  color: '#b22222',
  icon: dotaIcon('centaur_double_edge'),
  anim: 'cast_doubledgec_anim',
  animSeconds: 0.5,
  cast(ctx) {
    const target = pickTarget(ctx, range, 20)
    if (!target) return 'No enemy in reach'
    play(edge, target.position, { points: { 1: target.position, 4: ctx.pawn.position, 5: target.position }, seconds: 2 })
    sound(target.entity, edgeSound)
    for (const t of inRadius(ctx.team, target.position, radius)) hurt(ctx.player, t.entity, damage, 'Double Edge')
    hurtSelf(ctx, damage)
    return true
  },
}
