// Warpath (passive): Bristleback works himself into a fury with every spell
// he casts (Nasal Goo and Quill Spray, and the sprays his back lets loose
// don't count, as in Dota). Each stack adds 20 damage to his blows; any
// stack puts a run in his step (Deadlock's speed boost); 12 at most, each
// gone 20 s after it came.
//
// Dota's top level: +20 damage and +3% speed a stack, 12 stacks, 20 s. The
// look is Dota's bristleback_warpath, its glow on his fists (CP3 and CP4 on
// his model's attach_attack points), with Hero_Bristleback.Warpath.
import { HandPoints } from '../../../core/attack'
import { dotaSound } from '../../../core/dotasound'
import { dotaOnly, playIf, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { haste } from '../../../core/status'
import { dotaIcon } from '../../../hud/icons'
import type { HeroRuntime, SimpleSpell, SimpleSpellContext } from '../../simple'

const damagePerStack = 20
const maxStacks = 12
const stackSeconds = 20
const fury = dotaOnly('particles/units/heroes/hero_bristleback/bristleback_warpath.vpcf')
const stackSound = dotaSound('Hero_Bristleback.Bristleback.Active', '')

interface WarpathState {
  /** stacks are when each stack runs out. */
  stacks: number[]
  shown?: Played
  hands: HandPoints
  nextHaste: number
}

function warpathOf(hero: HeroRuntime): WarpathState {
  return hero.state<WarpathState>('warpath', () => ({ stacks: [], hands: new HandPoints(['attach_attack1', 'attach_attack2']), nextHaste: 0 }))
}

function calm(hero: HeroRuntime): void {
  const w = warpathOf(hero)
  w.stacks = []
  w.shown?.remove()
  w.shown = undefined
  hero.note('warpath', undefined)
}

/** warpathStack adds a stack: the spells call it as they go off. */
export function warpathStack(ctx: SimpleSpellContext): void {
  const w = warpathOf(ctx.hero)
  w.stacks.push(ctx.now + stackSeconds)
  if (w.stacks.length > maxStacks) w.stacks.shift()
  w.nextHaste = 0
  if (!w.shown) {
    const follow: Record<number, number> = {}
    const r = w.hands.entity(0)
    const l = w.hands.entity(1)
    if (r !== undefined) follow[3] = r
    if (l !== undefined) follow[4] = l
    w.shown = playIf(fury, ctx.pawn.position, { parent: ctx.pawn.entity, follow })
    sound(ctx.pawn.entity, stackSound)
  }
}

export const warpath: SimpleSpell = {
  id: 'warpath',
  name: 'Warpath',
  short: `Passive: each spell cast gives +${damagePerStack} attack damage and speed for ${stackSeconds}s (up to ${maxStacks}).`,
  cooldown: 0,
  color: '#e05a2a',
  icon: dotaIcon('bristleback_warpath'),
  passive: true,
  cast: () => 'Warpath is passive',
  frame(ctx) {
    const w = warpathOf(ctx.hero)
    // Synced every frame: a marker reads its attachment only after the frame it was made.
    w.hands.sync(ctx.hero.look)
    if (w.stacks.length === 0) return
    w.stacks = w.stacks.filter((until) => until > ctx.now)
    if (w.stacks.length === 0) return calm(ctx.hero)
    ctx.hero.note('warpath', `x${w.stacks.length}`)
    if (ctx.now >= w.nextHaste) {
      w.nextHaste = ctx.now + 0.5
      haste(ctx.pawn.entity, 1)
    }
  },
  modifyAttack(amount, _target, ctx) {
    return amount + warpathOf(ctx.hero).stacks.length * damagePerStack
  },
  died(hero) {
    calm(hero)
  },
  dispose(hero) {
    calm(hero)
    warpathOf(hero).hands.clear()
  },
}
