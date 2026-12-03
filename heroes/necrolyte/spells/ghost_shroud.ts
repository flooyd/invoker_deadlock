// Ghost Shroud: Necrophos slips into the realm between the living and the
// dead. For its duration he can't attack, attacks can't touch him (the mod's
// units' hits are all attacks, so they pass through him), and the magic that
// does reach him hurts 20% more. Enemies within 700 are slowed 25%, and his
// heals (Death Pulse) are 75% stronger.
//
// Dota's top level: 4.5 s, 16 s cooldown. The look is Dota's: necrolyte_spirit
// on him (he also goes translucent, as ethereal units do) and
// necrolyte_spirit_debuff on each slowed enemy.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, Marks, play, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { slow } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { unitOf } from '../../../mobs/ai'
import { dotaIcon } from '../../../hud/icons'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const seconds = 4.5
const radius = 700
const slowFactor = 1 - 0.25
const healBonus = 0.75
const magicTaken = 1.2
const spirit = dotaFx('particles/units/heroes/hero_necrolyte/necrolyte_spirit.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const slowed = dotaOnly('particles/units/heroes/hero_necrolyte/necrolyte_spirit_debuff.vpcf')
const castSound = dotaSound('Hero_Necrolyte.SpiritForm.Cast', 'Damage.Receive.Poison')

interface ShroudState {
  until: number
  shown?: Played
  marks: Marks
}

function shroudOf(hero: HeroRuntime): ShroudState {
  return hero.state<ShroudState>('ghost_shroud', () => ({ until: 0, marks: new Marks(slowed) }))
}

/** healAmplify is what Necrophos' heals are multiplied by now (Ghost Shroud's 75%). */
export function healAmplify(hero: HeroRuntime): number {
  return shroudOf(hero).until > 0 ? 1 + healBonus : 1
}

function end(hero: HeroRuntime): void {
  const s = shroudOf(hero)
  s.until = 0
  s.shown?.remove()
  s.shown = undefined
  s.marks.clear()
  hero.look?.setAlpha(255)
  hero.note('ghost_shroud', undefined)
}

export const ghostShroud: SimpleSpell = {
  id: 'ghost_shroud',
  name: 'Ghost Shroud',
  short: `${seconds}s ethereal: attacks pass through, can't attack, ${Math.round((1 - slowFactor) * 100)}% slow in ${radius}u, +${healBonus * 100}% heals.`,
  cooldown: 16,
  color: '#9be0a0',
  icon: dotaIcon('necrolyte_ghost_shroud'),
  anim: 'cast_ghost_shroud',
  animSeconds: 0.5,
  cast(ctx) {
    const s = shroudOf(ctx.hero)
    s.shown?.remove()
    s.until = ctx.now + seconds
    s.shown = play(spirit, ctx.pawn.position, { parent: ctx.pawn.entity })
    ctx.hero.holdAttack(s.until)
    ctx.hero.look?.setAlpha(110)
    sound(ctx.pawn.entity, castSound)
    return true
  },
  frame(ctx) {
    const s = shroudOf(ctx.hero)
    s.marks.sweep(ctx.now)
    if (s.until === 0) return
    if (ctx.now >= s.until) return end(ctx.hero)
    ctx.hero.note('ghost_shroud', `${Math.ceil(s.until - ctx.now)}s`)
    for (const t of inRadius(ctx.team, ctx.pawn.position, radius)) {
      slow(t.entity, 0.3, slowFactor)
      s.marks.mark(t.entity, t.position, ctx.now + 0.3)
    }
  },
  incoming(amount, hit, ctx) {
    if (shroudOf(ctx.hero).until === 0) return amount
    // A unit's blow is an attack: ethereal, it passes through.
    if (unitOf(hit.attacker)) return 0
    return amount * magicTaken
  },
  died(hero) {
    end(hero)
  },
  dispose(hero) {
    end(hero)
  },
}
