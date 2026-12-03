// Insatiable Hunger: for 14 s Broodmother's bites hit 70% harder and heal her
// for all the damage they deal.
//
// Dota's top level: +70% base attack damage, 100% lifesteal, 14 s, her
// spiderlings within 1200 get the lifesteal too, 30 s cooldown (25 here).
// The bonus counts on the whole blow (the mod's attacks have no base/bonus
// split), and the spiderlings (mob AI units, which can't be healed) don't
// share it. The look is Dota's broodmother_hunger_buff on her, with
// InsatiableHunger.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { dotaIcon } from '../../../hud/icons'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const seconds = 14
const bonus = 1.7
const lifesteal = 1
const hunger = dotaFx('particles/units/heroes/hero_broodmother/broodmother_hunger_buff.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const hungerSound = dotaSound('Hero_Broodmother.InsatiableHunger', 'Abrams.Melee.Swing')

interface HungerState {
  until: number
  shown?: Played
}

function hungerOf(hero: HeroRuntime): HungerState {
  return hero.state<HungerState>('insatiable_hunger', () => ({ until: 0 }))
}

function sate(hero: HeroRuntime): void {
  const h = hungerOf(hero)
  if (h.until === 0) return
  h.until = 0
  h.shown?.remove()
  h.shown = undefined
  hero.note('insatiable_hunger', undefined)
}

export const insatiableHunger: SimpleSpell = {
  id: 'insatiable_hunger',
  name: 'Insatiable Hunger',
  short: `${seconds}s: bites hit ${Math.round((bonus - 1) * 100)}% harder and heal you for ${lifesteal * 100}% of their damage.`,
  cooldown: 25,
  color: '#8b0000',
  icon: dotaIcon('broodmother_insatiable_hunger'),
  anim: 'broodmother_cast4_hunger_anim',
  animSeconds: 0.5,
  cast(ctx) {
    sate(ctx.hero)
    const h = hungerOf(ctx.hero)
    h.until = ctx.now + seconds
    h.shown = play(hunger, ctx.pawn.position, { parent: ctx.pawn.entity, seconds })
    sound(ctx.pawn.entity, hungerSound)
    return true
  },
  modifyAttack(amount, _target, ctx) {
    if (ctx.now >= hungerOf(ctx.hero).until) return amount
    const dealt = amount * bonus
    if (ctx.pawn.health < ctx.pawn.maxHealth) ctx.player.heal(dealt * lifesteal)
    return dealt
  },
  frame(ctx) {
    const h = hungerOf(ctx.hero)
    if (h.until === 0) return
    if (ctx.now >= h.until) return sate(ctx.hero)
    ctx.hero.note('insatiable_hunger', `${Math.ceil(h.until - ctx.now)}s`)
  },
  died(hero) {
    sate(hero)
  },
  dispose(hero) {
    sate(hero)
  },
}
