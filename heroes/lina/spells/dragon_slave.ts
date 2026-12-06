// Dragon Slave: Lina breathes a wave of dragon fire along the ground where she
// aims. It runs 1075 units, 275 wide at her hand narrowing to 200 at the end,
// and burns every enemy it passes for 245.
//
// Dota's top level: 1075 range, 1200 a second, 275 to 200 radius, 245
// damage, 8 s cooldown; the same here. The look is Dota's:
// lina_spell_dragon_slave flies by itself (CP1 = its velocity), so the server
// runs the same straight line for the hits and removes it where the line
// ends; lina_spell_dragon_slave_impact bursts on each enemy, with
// Hero_Lina.DragonSlave and DragonSlave.FireHair. A hit adds a Fiery Soul stack.
import { floorAt } from '../../../core/aim'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf } from '../../../core/dotafx'
import { addTicker, sound } from '../../../core/effects'
import { add, flat, scale } from '../../../core/math'
import { nearSegment } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import { chest } from '../../common'
import type { SimpleSpell } from '../../simple'
import { stoke } from './fiery_soul'

const length = 1075
const speed = 1200
const startWidth = 275
const endWidth = 200
const damage = 245
const wave = dotaFx('particles/units/heroes/hero_lina/lina_spell_dragon_slave.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const burn = dotaOnly('particles/units/heroes/hero_lina/lina_spell_dragon_slave_impact.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Lina.DragonSlave', 'Inferno.Incend.Cast'),
  hair: dotaSound('Hero_Lina.DragonSlave.FireHair', ''),
}

export const dragonSlave: SimpleSpell = {
  id: 'dragon_slave',
  name: 'Dragon Slave',
  short: `A wave of fire along the ground for ${length}u (${startWidth}-${endWidth} wide): ${damage} dmg to each enemy.`,
  cooldown: 8,
  color: '#ff7a1f',
  icon: dotaIcon('lina_dragon_slave'),
  anim: 'cast1_dragon_slave',
  animSeconds: 0.8,
  cast(ctx) {
    const dir = flat(ctx.aim(length).dir)
    const start = floorAt(add(ctx.pawn.position, scale(dir, 40)), 120, 300) ?? ctx.pawn.position
    const shown = play(wave, start, { points: { 1: scale(dir, speed) } })
    sound(ctx.pawn.entity, SOUND.cast)
    sound(ctx.pawn.entity, SOUND.hair)
    const { player, team, hero } = ctx
    const hit = new Set<number>()
    const t0 = ctx.now
    let last = start
    addTicker((now) => {
      const run = Math.min(length, (now - t0) * speed)
      const here = add(start, scale(dir, run))
      const width = startWidth + ((endWidth - startWidth) * run) / length
      for (const t of nearSegment(team, last, here, width)) {
        if (hit.has(t.entity)) continue
        if (hit.size === 0) stoke(hero)
        hit.add(t.entity)
        playIf(burn, chest(t), { parent: t.entity, seconds: 1.5 })
        hurt(player, t.entity, damage, 'Dragon Slave')
      }
      last = here
      if (run < length) return true
      shown.remove()
      return false
    })
    return true
  },
}
