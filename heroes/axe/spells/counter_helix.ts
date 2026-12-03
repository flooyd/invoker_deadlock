// Counter Helix (passive): every 4th hit Axe takes from an enemy, he spins
// his axe and deals 160 to every enemy within 275.
//
// Dota's top level: every 4 attacks on him, 160 pure damage in 275. Here any
// hit with an attacker counts (spells too), at most one spin each 0.3 s. The
// look is Dota's axe_counterhelix on him and his counter_helix_anim, with
// Hero_Axe.CounterHelix.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell, SimpleSpellContext } from '../../simple'

const hitsToSpin = 4
const radius = 275
const damage = 160
const spinFx = dotaFx('particles/units/heroes/hero_axe/axe_counterhelix.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const spinSound = dotaSound('Hero_Axe.CounterHelix', 'Abrams.Melee.Swing')

function helixOf(hero: HeroRuntime): { hits: number; last: number } {
  return hero.state('counter_helix', () => ({ hits: 0, last: 0 }))
}

/** spin is one Counter Helix: the axe swung round and every enemy near hit. */
export function spin(ctx: SimpleSpellContext): void {
  play(spinFx, ctx.pawn.position, { parent: ctx.pawn.entity, seconds: 1 })
  sound(ctx.pawn.entity, spinSound)
  ctx.hero.look?.play('counter_helix_anim', 0.5, ctx.now)
  for (const t of inRadius(ctx.team, ctx.pawn.position, radius)) hurt(ctx.player, t.entity, damage, 'Counter Helix')
}

export const counterHelix: SimpleSpell = {
  id: 'counter_helix',
  name: 'Counter Helix',
  short: `Passive: every ${hitsToSpin}th hit you take, spin for ${damage} damage to every enemy within ${radius}u.`,
  cooldown: 0,
  color: '#b8302a',
  icon: dotaIcon('axe_counter_helix'),
  passive: true,
  cast: () => 'Counter Helix is passive',
  incoming(amount, hit, ctx) {
    if (amount <= 0 || hit.attacker === undefined || hit.attacker === ctx.pawn.entity) return amount
    const h = helixOf(ctx.hero)
    h.hits++
    if (h.hits >= hitsToSpin && ctx.now - h.last >= 0.3) {
      h.hits = 0
      h.last = ctx.now
      spin(ctx)
    }
    ctx.hero.note('counter_helix', `${h.hits}/${hitsToSpin}`)
    return amount
  },
  dispose(hero) {
    hero.note('counter_helix', undefined)
  },
}
