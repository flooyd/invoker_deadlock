// Heartstopper Aura (passive): Necrophos stills the hearts around him. Every
// enemy within 700 loses 2.3% of its maximum health each second, for as long
// as it stays near him.
//
// Dota's top level, ticked every half second. Dota draws no particle for it
// (the debuff is an icon over the bar), so the slot counts the hearts it is
// stilling instead.
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import { vitals } from '../../common'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const radius = 700
const perSecond = 0.023
const tick = 0.5

function nextOf(hero: HeroRuntime): { next: number } {
  return hero.state('heartstopper', () => ({ next: 0 }))
}

export const heartstopperAura: SimpleSpell = {
  id: 'heartstopper_aura',
  name: 'Heartstopper Aura',
  short: `Passive: enemies within ${radius}u lose ${perSecond * 100}% of their max health a second.`,
  cooldown: 0,
  color: '#4f8f5a',
  icon: dotaIcon('necrolyte_heartstopper_aura'),
  passive: true,
  cast: () => 'Heartstopper Aura is passive',
  frame(ctx) {
    const s = nextOf(ctx.hero)
    if (ctx.now < s.next) return
    s.next = ctx.now + tick
    let stilled = 0
    for (const t of inRadius(ctx.team, ctx.pawn.position, radius)) {
      const v = vitals(t.entity)
      if (!v || v.health <= 0) continue
      hurt(ctx.player, t.entity, Math.max(1, v.max * perSecond * tick), 'Heartstopper Aura')
      stilled++
    }
    ctx.hero.note('heartstopper_aura', stilled > 0 ? `${stilled} near` : undefined)
  },
  dispose(hero) {
    hero.note('heartstopper_aura', undefined)
  },
}
