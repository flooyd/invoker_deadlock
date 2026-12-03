// Meat Shield (Dota's pudge_flesh_heap, renamed in game): Pudge covers
// himself in a layer of flesh that blocks a flat amount from every hit, of
// any type and from any source, for a while. Dota's top level: 26 blocked a
// hit for 7 s, 17 s cooldown.
//
// The look is Dota's own: pudge_fleshheap_block_activation, whose child
// draws status_shield.vmdl with the status_shield_fleshheap material (it
// needed converting: scripts/particles.mjs, override materials). Dota gives
// the ability no sound of its own, so the cast plays Pudge's Swallow, the
// nearest fleshy sound of his.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { dotaIcon } from '../../../hud/icons'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const seconds = 7
const block = 26
const shieldFx = dotaFx('particles/units/heroes/hero_pudge/pudge_fleshheap_block_activation.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf')
const castSound = dotaSound('Hero_Pudge.Swallow', 'Bookworm.Barrier.Shield.Start')

interface Shield {
  until: number
  fx: Played | undefined
}

function shieldOf(hero: HeroRuntime): Shield {
  return hero.state<Shield>('shield', () => ({ until: 0, fx: undefined }))
}

function end(hero: HeroRuntime): void {
  const s = shieldOf(hero)
  s.until = 0
  s.fx?.remove()
  s.fx = undefined
  hero.note('meat_shield', undefined)
}

export const meatShield: SimpleSpell = {
  id: 'meat_shield',
  name: 'Meat Shield',
  short: `${seconds}s: every hit you take is ${block} smaller.`,
  cooldown: 17,
  color: '#d98a7a',
  icon: dotaIcon('pudge_flesh_heap'),
  cast(ctx) {
    const s = shieldOf(ctx.hero)
    s.fx?.remove()
    s.until = ctx.now + seconds
    s.fx = play(shieldFx, ctx.pawn.position, { parent: ctx.pawn.entity })
    sound(ctx.pawn.entity, castSound)
    return true
  },
  frame(ctx) {
    const s = shieldOf(ctx.hero)
    if (s.fx === undefined) return
    const left = s.until - ctx.now
    if (left <= 0) return end(ctx.hero)
    ctx.hero.note('meat_shield', `${Math.ceil(left)}s`)
  },
  incoming(amount, _hit, ctx) {
    return ctx.now < shieldOf(ctx.hero).until ? Math.max(0, amount - block) : amount
  },
  died(hero) {
    end(hero)
  },
  dispose(hero) {
    end(hero)
  },
}
