// Divine Favor: Chen's aura heals every allied hero within 1200 for 6
// health a second. Cast on the ally under the crosshair (or himself, with
// none there) it blesses them for 6 s: Chen blessed takes half damage; an
// ally blessed is healed 40 a second instead.
//
// Dota's top level: 6 regen a second in a 1200 aura, +20 armor and +20%
// healing for 6 s, 14 s cooldown. The mod has no armor, and hears damage
// only to the caster, so +20 armor (about half of physical damage in Dota)
// is a 50% cut on Chen alone; an ally gets a heal over time in its place.
// His converted creeps (AI units, which can't be healed) don't share it.
// The look is Dota's chen_divine_favor as it lands and
// chen_divine_favor_buff on the blessed, with DivineFavor.Cast and
// DivineFavor.Target.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { flatDistance } from '../../../core/math'
import { dotaIcon } from '../../../hud/icons'
import type { Player } from 'modlock'
import { alliedHeroes } from '../../common'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const auraRadius = 1200
const regen = 6
const range = 1200
const seconds = 6
const cut = 0.5
const allyHeal = 40
const favor = dotaFx('particles/units/heroes/hero_chen/chen_divine_favor.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf')
const blessed = dotaOnly('particles/units/heroes/hero_chen/chen_divine_favor_buff.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Chen.DivineFavor.Cast', 'Abrams.Melee.Swing'),
  target: dotaSound('Hero_Chen.DivineFavor.Target', ''),
}

interface FavorState {
  nextTick: number
  /** selfUntil: Chen's own blessing. */
  selfUntil: number
  ally?: { player: Player; entity: number; until: number }
  shown?: Played
}

function favorOf(hero: HeroRuntime): FavorState {
  return hero.state<FavorState>('divine_favor', () => ({ nextTick: 0, selfUntil: 0 }))
}

export const divineFavor: SimpleSpell = {
  id: 'divine_favor',
  name: 'Divine Favor',
  short: `Aura: allies within ${auraRadius}u heal ${regen}/s. Bless the ally under the crosshair (or you) ${seconds}s: you take half damage, an ally heals ${allyHeal}/s.`,
  cooldown: 14,
  color: '#fff8dc',
  icon: dotaIcon('chen_divine_favor'),
  anim: 'cast2_testoffaith_anim',
  animSeconds: 0.4,
  cast(ctx) {
    const f = favorOf(ctx.hero)
    const aimed = ctx.aim(range).point
    const ally = alliedHeroes(ctx.team, ctx.pawn.position, range)
      .filter((a) => a.entity !== ctx.pawn.entity && flatDistance(a.position, aimed) < 250)
      .sort((a, b) => flatDistance(a.position, aimed) - flatDistance(b.position, aimed))[0]
    f.shown?.remove()
    sound(ctx.pawn.entity, SOUND.cast)
    if (ally) {
      f.ally = { player: ally.player, entity: ally.entity, until: ctx.now + seconds }
      play(favor, ally.position, { parent: ally.entity, seconds: 2 })
      f.shown = playIf(blessed, ally.position, { parent: ally.entity, seconds })
      sound(ally.entity, SOUND.target)
    } else {
      f.selfUntil = ctx.now + seconds
      play(favor, ctx.pawn.position, { parent: ctx.pawn.entity, seconds: 2 })
      f.shown = playIf(blessed, ctx.pawn.position, { parent: ctx.pawn.entity, seconds })
      sound(ctx.pawn.entity, SOUND.target)
    }
    return true
  },
  incoming(amount, _hit, ctx) {
    return ctx.now < favorOf(ctx.hero).selfUntil ? amount * (1 - cut) : amount
  },
  frame(ctx) {
    const f = favorOf(ctx.hero)
    if (ctx.now < f.nextTick) return
    f.nextTick = ctx.now + 0.5
    for (const a of alliedHeroes(ctx.team, ctx.pawn.position, auraRadius)) {
      const p = a.player.pawn()
      if (p && p.health < p.maxHealth) a.player.heal(regen / 2)
    }
    if (f.ally && ctx.now < f.ally.until) {
      const p = f.ally.player.pawn()
      if (p && p.entity === f.ally.entity && p.health > 0 && p.health < p.maxHealth) f.ally.player.heal(allyHeal / 2)
    } else f.ally = undefined
  },
  died(hero) {
    const f = favorOf(hero)
    f.shown?.remove()
    f.shown = undefined
    f.selfUntil = 0
    f.ally = undefined
  },
}
