// Viscous Nasal Goo: Bristleback sneezes a glob of snot at the enemy in front
// of him. It slows the target 12%, and 8% more for each stack (casts stack up
// to 6 and refresh the 5 s), and strips its armor: here, everything
// Bristleback does to it hits 4% harder a stack.
//
// Dota's top level: 1.75 s cooldown, 650 range, 5 s, 6 stacks (its 12% a
// stack would freeze a unit in place at 6, so 8% here). The look is Dota's:
// bristleback_viscous_nasal_goo flies to CP1 (the target) at CP2.x,
// bristleback_viscous_nasal_goo_debuff drips on the target and
// bristleback_viscous_nasal_stack counts the stacks over it (CP1.y).
import { after } from 'modlock'

import { now } from '../../../core/clock'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { slow } from '../../../core/status'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { chest, pickTarget } from '../../common'
import type { HeroRuntime, SimpleSpell } from '../../simple'
import { warpathStack } from './warpath'

const range = 800
const seconds = 5
const maxStacks = 6
const baseSlow = 0.12
const slowPerStack = 0.08
const ampPerStack = 0.04
const speed = 2000
const glob = dotaFx('particles/units/heroes/hero_bristleback/bristleback_viscous_nasal_goo.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const dripping = dotaOnly('particles/units/heroes/hero_bristleback/bristleback_viscous_nasal_goo_debuff.vpcf')
const counter = dotaOnly('particles/units/heroes/hero_bristleback/bristleback_viscous_nasal_stack.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Bristleback.ViscousGoo.Cast', ''),
  target: dotaSound('Hero_Bristleback.ViscousGoo.Target', 'Damage.Receive.Poison'),
}

interface Gooed {
  stacks: number
  until: number
  drip?: Played
  count?: Played
}

function gooOf(hero: HeroRuntime): Map<number, Gooed> {
  return hero.state('viscous_nasal_goo', () => new Map<number, Gooed>())
}

function wipe(g: Gooed): void {
  g.drip?.remove()
  g.count?.remove()
}

/** gooAmp is how much harder Bristleback hits this unit for its goo (its lost armor). */
export function gooAmp(hero: HeroRuntime, entity: number): number {
  const g = gooOf(hero).get(entity)
  return g ? 1 + g.stacks * ampPerStack : 1
}

export const viscousNasalGoo: SimpleSpell = {
  id: 'viscous_nasal_goo',
  name: 'Viscous Nasal Goo',
  short: `Goo the enemy in front: ${baseSlow * 100}% slow +${slowPerStack * 100}% and +${ampPerStack * 100}% damage taken a stack, ${maxStacks} stacks, ${seconds}s.`,
  cooldown: 1.75,
  color: '#9fc23c',
  icon: dotaIcon('bristleback_viscous_nasal_goo'),
  anim: 'nasal_goo_anim',
  animSeconds: 0.45,
  cast(ctx) {
    const target = pickTarget(ctx, range, 12)
    if (!target) return 'No enemy to goo'
    const { team, hero } = ctx
    const from = chest(ctx.pawn, 70)
    const travel = Math.hypot(target.position.x - from.x, target.position.y - from.y) / speed
    const flying = play(glob, from, { follow: { 1: target.entity }, points: { 2: { x: speed, y: 0, z: 0 } } })
    sound(ctx.pawn.entity, SOUND.cast)
    warpathStack(ctx)
    after(travel, () => {
      flying.remove()
      const t = findTarget(team, target.entity)
      if (!t) return
      const goo = gooOf(hero)
      const g = goo.get(t.entity) ?? { stacks: 0, until: 0 }
      g.stacks = Math.min(maxStacks, g.stacks + 1)
      g.until = now() + seconds
      if (!g.drip) g.drip = playIf(dripping, t.position, { parent: t.entity })
      g.count?.remove()
      g.count = playIf(counter, { ...t.position, z: t.position.z + 130 }, { parent: t.entity, points: { 1: { x: 0, y: g.stacks, z: 0 } } })
      goo.set(t.entity, g)
      slow(t.entity, seconds, 1 - Math.min(0.8, baseSlow + slowPerStack * g.stacks))
      sound(t.entity, SOUND.target)
    })
    return true
  },
  frame(ctx) {
    const goo = gooOf(ctx.hero)
    for (const [entity, g] of goo) {
      if (ctx.now < g.until && findTarget(ctx.team, entity)) continue
      wipe(g)
      goo.delete(entity)
    }
  },
  modifyAttack(amount, target, ctx) {
    return amount * gooAmp(ctx.hero, target.entity)
  },
  died(hero) {
    for (const g of gooOf(hero).values()) wipe(g)
    gooOf(hero).clear()
  },
  dispose(hero) {
    for (const g of gooOf(hero).values()) wipe(g)
    gooOf(hero).clear()
  },
}
