// Skeleton Walk: Clinkz fades into smoke and walks unseen and faster for up
// to 45 s. His first attack, or any spell but Strafe and Death Pact, ends it,
// and as it ends 4 Skeleton Archers rise around him and fight for 30 s
// (heroes/clinkz/archers.ts).
//
// Dota's top level: 45 s invisible after a 0.6 s fade, +45% move speed,
// passes through units, 4 archers for 30 s as it ends, 18 s cooldown (14
// here). Invisibility is Deadlock's MODIFIER_STATE_INVISIBLE_TO_ENEMY (Ghost
// Walk, Shadow Walk), the speed its speed boost (haste). The look is Dota's
// clinkz_windwalk as he fades (CP1 the model, which its embers rise from),
// with Hero_Clinkz.WindWalk; the archers rise in clinkz_burning_army_start
// with Skeleton_Archer.Spawn.
import { holdModifierState } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { haste } from '../../../core/status'
import { dotaIcon } from '../../../hud/icons'
import type { HeroRuntime, SimpleSpell, SimpleSpellContext } from '../../simple'
import { archerCount, archerSeconds, dismissArchers, liveArchers, raiseArchers } from '../archers'

const seconds = 45
const fade = 0.6
const smoke = dotaFx('particles/units/heroes/hero_clinkz/clinkz_windwalk.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const walkSound = dotaSound('Hero_Clinkz.WindWalk', 'Abrams.Melee.Swing')

interface WalkState {
  /** entity is the pawn made invisible, once faded in. */
  entity?: number
  from: number
  until: number
  nextHaste: number
}

function walkOf(hero: HeroRuntime): WalkState {
  return hero.state<WalkState>('skeleton_walk', () => ({ from: 0, until: 0, nextHaste: 0 }))
}

/** end takes Clinkz out of the walk; raise: his archers come up (not on death or a hero change). */
function end(hero: HeroRuntime, ctx: SimpleSpellContext | undefined): void {
  const w = walkOf(hero)
  if (w.until === 0) return
  if (w.entity !== undefined) holdModifierState(w.entity, 'MODIFIER_STATE_INVISIBLE_TO_ENEMY', false)
  w.until = 0
  w.entity = undefined
  hero.note('skeleton_walk', undefined)
  if (ctx) raiseArchers(ctx)
}

/** attackBreaksWalk ends the walk as Clinkz looses an arrow (Searing Arrows calls it on every throw). */
export function attackBreaksWalk(ctx: SimpleSpellContext): void {
  end(ctx.hero, ctx)
}

export const skeletonWalk: SimpleSpell = {
  id: 'skeleton_walk',
  name: 'Skeleton Walk',
  short: `Unseen and faster for ${seconds}s; it ends on your attack or a spell, and ${archerCount} Skeleton Archers rise to fight ${archerSeconds}s.`,
  cooldown: 14,
  color: '#c0482a',
  icon: dotaIcon('clinkz_wind_walk'),
  cast(ctx) {
    end(ctx.hero, ctx)
    const w = walkOf(ctx.hero)
    w.from = ctx.now + fade
    w.until = ctx.now + seconds
    const body = ctx.hero.look?.modelEntity ?? ctx.pawn.entity
    play(smoke, ctx.pawn.position, { parent: body, follow: { 1: body }, seconds: 2.5 })
    sound(ctx.pawn.entity, walkSound)
    return true
  },
  afterCast(spellId, ctx) {
    if (spellId !== 'skeleton_walk' && spellId !== 'strafe' && spellId !== 'death_pact' && spellId !== 'searing_arrows') end(ctx.hero, ctx)
  },
  frame(ctx) {
    liveArchers(ctx.hero)
    const w = walkOf(ctx.hero)
    if (w.until === 0) return
    if (ctx.now >= w.until) return end(ctx.hero, ctx)
    if (ctx.now < w.from) return
    // Faded: invisible, and the speed boost kept up.
    if (w.entity === undefined) {
      w.entity = ctx.pawn.entity
      holdModifierState(w.entity, 'MODIFIER_STATE_INVISIBLE_TO_ENEMY', true)
    }
    if (ctx.now >= w.nextHaste) {
      w.nextHaste = ctx.now + 0.25
      haste(ctx.pawn.entity, 0.4)
    }
    ctx.hero.note('skeleton_walk', `${Math.ceil(w.until - ctx.now)}s`)
  },
  died(hero) {
    end(hero, undefined)
    dismissArchers(hero)
  },
  dispose(hero) {
    end(hero, undefined)
    dismissArchers(hero)
  },
}
