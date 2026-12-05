// Mana Void: Anti-Mage punishes the enemy in front of him for its missing
// mana: 1 damage for each point it lacks, to it and every enemy within 500,
// and a 0.3 s stun to it.
//
// Deadlock's units have no mana, so the missing mana is the pool Mana Break
// keeps for each unit (750 full), plus 250 a hero is taken to have spent
// already in a fight (mobs: 0). Dota's top level: 600 range, 1 a missing
// point, 500 radius, 0.3 s stun, 70 s cooldown (60 here). The look is
// Dota's antimage_manavoid on the target (CP1.x the radius), with
// ManaVoidCast and ManaVoid.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { stun } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { pickTarget } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'
import { manaOf, manaPool } from './mana_break'

const range = 600
const radius = 500
const spent = 250
const stunSeconds = 0.3
const voidFx = dotaFx('particles/units/heroes/hero_antimage/antimage_manavoid.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Antimage.ManaVoidCast', 'Abrams.Melee.Swing', 'ult'),
  blast: dotaSound('Hero_Antimage.ManaVoid', 'Damage.Send.Crit', 'ult'),
}

export const manaVoid: SimpleSpell = {
  id: 'mana_void',
  name: 'Mana Void',
  short: `The enemy in front takes 1 per mana it lacks (Mana Break's pools), as do all within ${radius}u; a ${stunSeconds}s stun.`,
  cooldown: 60,
  color: '#2f5aff',
  icon: dotaIcon('antimage_mana_void'),
  anim: 'cast_mana_void',
  animSeconds: 0.4,
  cast(ctx) {
    const target = pickTarget(ctx, range, 15)
    if (!target) return 'No enemy to void'
    const missing = manaPool - manaOf(target.entity) + (target.kind !== 'hero' ? 0 : spent)
    sound(ctx.pawn.entity, SOUND.cast)
    play(voidFx, target.position, { points: { 1: { x: radius, y: radius, z: radius } }, seconds: 2 })
    sound(target.entity, SOUND.blast)
    stun(target.entity, stunSeconds)
    for (const t of inRadius(ctx.team, target.position, radius)) hurt(ctx.player, t.entity, missing, 'Mana Void')
    return true
  },
}
