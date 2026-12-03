// Primal Roar: Beastmaster roars at the enemy in front of him: 300 damage and
// a 4 s stun to it. Everything between them takes 300 too, is shoved out of
// the way and slowed 60% for 4 s, and Beastmaster runs faster for 2 s.
//
// Dota's top level: 600 range, 300 damage, 4 s stun, 300 path width, 60%
// slows for 4 s, +40% move speed for 2 s (Deadlock's speed boost), 60 s
// cooldown (50 here). Mobs in the path are shoved aside (`push`). The look
// is Dota's beastmaster_primal_roar from him to the target (CP1 its end)
// and beastmaster_primal_target on it, with Primal_Roar.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { flat, rotateFlat, scale, sub } from '../../../core/math'
import { haste, push, slow, stun } from '../../../core/status'
import { nearSegment } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { pickTarget } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'
import { axeAmp } from './wild_axes'

const range = 600
const damage = 300
const stunSeconds = 4
const width = 300
const roar = dotaFx('particles/units/heroes/hero_beastmaster/beastmaster_primal_roar.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const struck = dotaOnly('particles/units/heroes/hero_beastmaster/beastmaster_primal_target.vpcf')
const roarSound = dotaSound('Hero_Beastmaster.Primal_Roar', 'Abrams.Melee.Swing', 'ult')

export const primalRoar: SimpleSpell = {
  id: 'primal_roar',
  name: 'Primal Roar',
  short: `Roar at the enemy in front: ${damage} and a ${stunSeconds}s stun; all in between take ${damage}, are shoved aside and slowed.`,
  cooldown: 50,
  color: '#b22222',
  icon: dotaIcon('beastmaster_primal_roar'),
  anim: 'cast4_primal_roar_anim',
  animSeconds: 0.6,
  cast(ctx) {
    const target = pickTarget(ctx, range, 20)
    if (!target) return 'No enemy to roar at'
    const from = ctx.pawn.position
    play(roar, from, { points: { 1: target.position }, seconds: 2 })
    playIf(struck, target.position, { parent: target.entity, points: { 1: target.position, 2: target.position }, seconds: 2 })
    sound(ctx.pawn.entity, roarSound)
    haste(ctx.pawn.entity, 2)
    hurt(ctx.player, target.entity, damage * axeAmp(target.entity), 'Primal Roar')
    stun(target.entity, stunSeconds)
    const dir = flat(sub(target.position, from))
    for (const t of nearSegment(ctx.team, from, target.position, width / 2)) {
      if (t.entity === target.entity) continue
      hurt(ctx.player, t.entity, damage * axeAmp(t.entity), 'Primal Roar path')
      slow(t.entity, stunSeconds, 0.4)
      if (t.kind !== 'mob') continue
      // Shoved to whichever side of the roar it stood on.
      const off = sub(t.position, from)
      const side = dir.x * off.y - dir.y * off.x >= 0 ? 90 : -90
      push(t.entity, scale(rotateFlat(dir, side), 900), 0.3)
    }
    return true
  },
}
