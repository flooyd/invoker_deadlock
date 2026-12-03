// Toss: Tiny grabs the nearest enemy within 275 of him and hurls it at the
// enemy (or spot) under his crosshair, up to 1100 away. Where it lands,
// every enemy within 275, the thrown one too, takes damage, plus Grow's
// bonus, as in Dota. (Dota can throw allies too; there are none here.)
//
// The flight is the mob's lift (an arc) and a push along the ground.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { distance, scale, sub } from '../../../core/math'
import { lift, push } from '../../../core/status'
import { findTarget, inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { groundPoint, pickTarget } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'
import { after } from 'modlock'
import { growTossDamage } from './grow'

const grab = 300
const range = 1100
const radius = 275
const damage = 360
const flight = 1.1
const blurFx = dotaFx('particles/units/heroes/hero_tiny/tiny_toss_blur.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf')
const impactFx = dotaFx('particles/units/heroes/hero_tiny/tiny_toss_impact.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')

export const toss: SimpleSpell = {
  id: 'toss',
  name: 'Toss',
  short: `Throw the nearest enemy within ${grab} at your crosshair: ${damage + growTossDamage} to all within ${radius} where it lands.`,
  cooldown: 11,
  color: '#c8b48c',
  icon: dotaIcon('tiny_toss'),
  anim: 'tiny_04_cast_toss',
  animSeconds: 0.7,
  cast(ctx) {
    const { player, team } = ctx
    const aimed = pickTarget(ctx, range)
    const me = ctx.pawn.position
    // The nearest enemy that's a mob (the only units that fly), not the one aimed at.
    const thrown = inRadius(team, me, grab)
      .filter((t) => t.kind === 'mob' && t.entity !== aimed?.entity)
      .sort((a, b) => distance(a.position, me) - distance(b.position, me))[0]
    if (!thrown) return `No enemy within ${grab} to toss`
    const target = aimed?.position ?? groundPoint(ctx, range)
    lift(thrown.entity, flight)
    push(thrown.entity, scale(sub(target, thrown.position), 1 / flight), flight)
    play(blurFx, thrown.position, { parent: thrown.entity, seconds: flight })
    sound(ctx.pawn.entity, dotaSound('Ability.TossThrow', 'Lash.A4.Death.Slam.Throw'))
    sound(thrown.entity, dotaSound('Hero_Tiny.Toss.Target', ''))
    after(flight, () => {
      // Land where the thrown one actually came down (a wall may have stopped it).
      const at = findTarget(team, thrown.entity)?.position ?? target
      play(impactFx, at, { seconds: 2 })
      const hit = inRadius(team, at, radius)
      for (const t of hit) hurt(player, t.entity, damage + growTossDamage, 'Toss')
      sound(hit[0]?.entity ?? thrown.entity, dotaSound('Ability.TossImpact', 'Abrams.A4.Leap.Impact'))
    })
    return true
  },
}
