// Shadow Walk: Bounty Hunter vanishes for 35 s and runs faster. His first
// blow out of it stuns the target for 1.5 s and ends the walk; casting any
// spell but Track ends it too.
//
// Dota's top level: 35 s invisible after a 0.25 s fade, +18% move speed,
// passes through units, the breaking attack stuns 1.5 s, 15 s cooldown.
// Invisibility is Deadlock's MODIFIER_STATE_INVISIBLE_TO_ENEMY (Invoker's
// Ghost Walk), the speed its speed boost. The look is Dota's
// bounty_hunter_windwalk as he fades, with WindWalk.
import { holdModifierState } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { haste, stun } from '../../../core/status'
import { dotaIcon } from '../../../hud/icons'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const seconds = 35
const fade = 0.25
const stunSeconds = 1.5
const smoke = dotaFx('particles/units/heroes/hero_bounty_hunter/bounty_hunter_windwalk.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const walkSound = dotaSound('Hero_BountyHunter.WindWalk', 'Abrams.Melee.Swing')

interface WalkState {
  /** entity is the pawn made invisible, once faded in. */
  entity?: number
  from: number
  until: number
  nextHaste: number
}

function walkOf(hero: HeroRuntime): WalkState {
  return hero.state<WalkState>('shadow_walk', () => ({ from: 0, until: 0, nextHaste: 0 }))
}

/** walking reports whether Bounty Hunter is in Shadow Walk (faded in). */
function walking(hero: HeroRuntime, now: number): boolean {
  const w = walkOf(hero)
  return w.until > 0 && now >= w.from
}

function reveal(hero: HeroRuntime): void {
  const w = walkOf(hero)
  if (w.until === 0) return
  if (w.entity !== undefined) holdModifierState(w.entity, 'MODIFIER_STATE_INVISIBLE_TO_ENEMY', false)
  w.until = 0
  w.entity = undefined
  hero.note('shadow_walk', undefined)
}

export const shadowWalk: SimpleSpell = {
  id: 'shadow_walk',
  name: 'Shadow Walk',
  short: `Invisible and faster for ${seconds}s; your first blow out of it stuns ${stunSeconds}s. Spells but Track end it.`,
  cooldown: 15,
  color: '#556b8f',
  icon: dotaIcon('bounty_hunter_wind_walk'),
  anim: 'cast_shadow_walk_ally',
  animSeconds: 0.3,
  cast(ctx) {
    reveal(ctx.hero)
    const w = walkOf(ctx.hero)
    w.from = ctx.now + fade
    w.until = ctx.now + seconds
    play(smoke, ctx.pawn.position, { parent: ctx.pawn.entity, seconds: 2 })
    sound(ctx.pawn.entity, walkSound)
    return true
  },
  afterCast(spellId, ctx) {
    if (spellId !== 'shadow_walk' && spellId !== 'track') reveal(ctx.hero)
  },
  modifyAttack(amount, target, ctx) {
    if (!walking(ctx.hero, ctx.now)) return amount
    stun(target.entity, stunSeconds)
    reveal(ctx.hero)
    return amount
  },
  frame(ctx) {
    const w = walkOf(ctx.hero)
    if (w.until === 0) return
    if (ctx.now >= w.until) return reveal(ctx.hero)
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
    ctx.hero.note('shadow_walk', `${Math.ceil(w.until - ctx.now)}s`)
  },
  died(hero) {
    reveal(hero)
  },
  dispose(hero) {
    reveal(hero)
  },
}
