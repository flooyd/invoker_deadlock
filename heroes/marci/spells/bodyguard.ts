// Bodyguard: Marci's fists heal her by 30% of the damage they deal, and hit
// 30% harder. Cast, she raises a 300 barrier for 7 s that soaks the damage
// she takes, and her hits on enemies restore it by 30% of their damage.
//
// Dota's top level: 30% lifesteal and +30% base attack damage always; cast
// on an ally (600 range) for 7 s, sharing 75% of both and a 300 barrier for
// the pair, 18 s cooldown (14 here). The mod hears damage only to the hero
// casting, so the barrier is hers alone. The look is Dota's
// marci_sidekick_self_buff on her while the barrier holds, with
// Hero_Marci.Guardian.Applied.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { dotaIcon } from '../../../hud/icons'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const lifesteal = 0.3
const bonus = 0.3
const barrier = 300
const seconds = 7
const restore = 0.3
const shield = dotaFx('particles/units/heroes/hero_marci/marci_sidekick_self_buff.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const appliedSound = dotaSound('Hero_Marci.Guardian.Applied', '')

interface GuardState {
  left: number
  until: number
  shown?: Played
}

function guardOf(hero: HeroRuntime): GuardState {
  return hero.state<GuardState>('bodyguard', () => ({ left: 0, until: 0 }))
}

function drop(hero: HeroRuntime): void {
  const g = guardOf(hero)
  g.left = 0
  g.until = 0
  g.shown?.remove()
  g.shown = undefined
  hero.note('bodyguard', undefined)
}

export const bodyguard: SimpleSpell = {
  id: 'bodyguard',
  name: 'Bodyguard',
  short: `Passive: +${bonus * 100}% attack damage and ${lifesteal * 100}% lifesteal. Cast: a ${barrier} barrier for ${seconds}s, refilled by ${restore * 100}% of your hits.`,
  cooldown: 14,
  color: '#f0c050',
  icon: dotaIcon('marci_bodyguard'),
  anim: 'marci_cast_guardian_ally_blend',
  animSeconds: 0.4,
  cast(ctx) {
    drop(ctx.hero)
    const g = guardOf(ctx.hero)
    g.left = barrier
    g.until = ctx.now + seconds
    g.shown = play(shield, ctx.pawn.position, { parent: ctx.pawn.entity, seconds })
    sound(ctx.pawn.entity, appliedSound)
    ctx.hero.note('bodyguard', `${barrier}`)
    return true
  },
  modifyAttack(amount) {
    return amount * (1 + bonus)
  },
  attackHit(_target, ctx) {
    const blow = ctx.hero.attack?.damage ?? 0
    const dealt = blow * (1 + bonus)
    if (dealt <= 0) return
    if (ctx.pawn.health < ctx.pawn.maxHealth) ctx.player.heal(dealt * lifesteal)
    const g = guardOf(ctx.hero)
    if (ctx.now < g.until) {
      g.left = Math.min(barrier, g.left + dealt * restore)
      ctx.hero.note('bodyguard', `${Math.round(g.left)}`)
    }
  },
  incoming(amount, _hit, ctx) {
    const g = guardOf(ctx.hero)
    if (ctx.now >= g.until || g.left <= 0) return amount
    const soaked = Math.min(g.left, amount)
    g.left -= soaked
    ctx.hero.note('bodyguard', `${Math.round(g.left)}`)
    return amount - soaked
  },
  frame(ctx) {
    const g = guardOf(ctx.hero)
    if (g.until > 0 && (ctx.now >= g.until || g.left <= 0)) drop(ctx.hero)
  },
  died(hero) {
    drop(hero)
  },
  dispose(hero) {
    drop(hero)
  },
}
