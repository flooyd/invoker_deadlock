// Hand of God: Chen calls on his god to heal every allied hero on the map:
// 400 at once, then 40 a second for 10 s.
//
// Dota's top level: 400 heal and 40 a second for 10 s on every allied hero
// and his controlled units, 110 s cooldown (80 here). The mod's units can't
// be healed, so his creeps are left out. The look is Dota's
// chen_hand_of_god on everyone healed, with HandOfGodHealHero.
import { pawns } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { dotaIcon } from '../../../hud/icons'
import type { Player } from 'modlock'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const initial = 400
const perSecond = 40
const seconds = 10
const light = dotaFx('particles/units/heroes/hero_chen/chen_hand_of_god.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf')
const healSound = dotaSound('Hero_Chen.HandOfGodHealHero', 'Abrams.Melee.Swing', 'ult')

interface GodState {
  until: number
  next: number
  healed: { player: Player; entity: number }[]
}

function godOf(hero: HeroRuntime): GodState {
  return hero.state<GodState>('hand_of_god', () => ({ until: 0, next: 0, healed: [] }))
}

export const handOfGod: SimpleSpell = {
  id: 'hand_of_god',
  name: 'Hand of God',
  short: `Heal every allied hero on the map: ${initial} now, then ${perSecond}/s for ${seconds}s.`,
  cooldown: 80,
  color: '#ffffe0',
  icon: dotaIcon('chen_hand_of_god'),
  anim: 'cast5_handofgod_anim',
  animSeconds: 0.6,
  cast(ctx) {
    const g = godOf(ctx.hero)
    g.until = ctx.now + seconds
    g.next = ctx.now + 0.5
    g.healed = []
    for (const { player, pawn } of pawns()) {
      if (pawn.team !== ctx.team || pawn.health <= 0) continue
      play(light, pawn.position, { parent: pawn.entity, seconds: 2 })
      sound(pawn.entity, healSound)
      player.heal(initial)
      g.healed.push({ player, entity: pawn.entity })
    }
    return true
  },
  frame(ctx) {
    const g = godOf(ctx.hero)
    if (g.until === 0) return
    if (ctx.now >= g.until) {
      g.until = 0
      g.healed = []
      ctx.hero.note('hand_of_god', undefined)
      return
    }
    ctx.hero.note('hand_of_god', `${Math.ceil(g.until - ctx.now)}s`)
    if (ctx.now < g.next) return
    g.next += 0.5
    for (const h of g.healed) {
      const p = h.player.pawn()
      if (p && p.entity === h.entity && p.health > 0 && p.health < p.maxHealth) h.player.heal(perSecond / 2)
    }
  },
}
