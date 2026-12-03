// Tree Grab: Tiny pulls up a tree and swings it for his next 8 attacks: +40
// damage, and each blow splashes its full damage onto enemies around the one
// struck. While he holds it, the key throws it (Tree Throw): it flies at the
// enemy or spot under the crosshair, up to 1000 away, and lands as one of his
// attacks with the splash, using the tree up, as in Dota.
//
// Deadlock's maps have no trees to grab, so he grabs one from nowhere. He's
// drawn holding Dota's tree (models.gen.ts tiny_04_tree: tiny_04 with
// tiny_01_tree borrowed, assets/prepare_hero.py BORROWED), with his tree
// animations.
import type { Vector } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { addTicker, marker, sound } from '../../../core/effects'
import { add, distance, flat, scale, sub } from '../../../core/math'
import { findTarget, inRadius, type Target } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { chest, groundPoint, handOf, pickTarget } from '../../common'
import { hurt } from '../../spell'
import { dotaLook, type HeroRuntime, type SimpleSpell, type SimpleSpellContext } from '../../simple'
import { growDamage } from './grow'

const attacks = 8
const bonus = 40
const splashRadius = 220
const throwRange = 1000
const throwSpeed = 900
const cooldown = 7
const treeLook = dotaLook('tiny_04_tree', { idle: 'tiny_04_idle_tree', run: 'tiny_04_run_tree', death: 'tiny_04_death_tree' })
const cleaveFx = dotaFx('particles/units/heroes/hero_tiny/tiny_craggy_cleave.vpcf', 'particles/abilities/melee/melee_impact_heavy.vpcf')
// The thrown tree is Dota's tracking projectile: it flies itself toward CP1 (a
// marker this code moves onto the target) no faster than CP2.x, and writes its
// own position into CP3. Setting CP3 and moving the particle, as the linear
// throw (tiny_tree_linear_proj) was driven before, left it at the hand.
const throwFx = dotaFx('particles/units/heroes/hero_tiny/tiny_tree_proj.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf')

interface Tree {
  left: number
  /** blow is the last swing's damage, for its splash (modifyAttack -> attackHit). */
  blow: number
}

function treeOf(hero: HeroRuntime): Tree {
  return hero.state<Tree>('tree_grab', () => ({ left: 0, blow: 0 }))
}

function drop(hero: HeroRuntime, now: number): void {
  treeOf(hero).left = 0
  hero.swapModel(undefined, now)
  hero.setAttackAnims(undefined)
  hero.note('tree_grab', undefined)
}

/** splash hits the enemies around target (not target) for amount. */
function splash(ctx: SimpleSpellContext, at: Vector, skip: number | undefined, amount: number, dir: Vector): void {
  play(cleaveFx, at, { points: { 1: at, 2: add(at, scale(dir, 120)) }, seconds: 1.5 })
  for (const t of inRadius(ctx.team, at, splashRadius)) {
    if (t.entity !== skip) hurt(ctx.player, t.entity, amount, 'Tree splash')
  }
}

/** treeThrow flies the tree to the crosshair and lands it as one splashing attack. */
function treeThrow(ctx: SimpleSpellContext): true | string {
  const aimed = pickTarget(ctx, throwRange)
  const goal = aimed ? chest(aimed) : groundPoint(ctx, throwRange)
  const from = handOf(ctx)
  const amount = (ctx.hero.attack?.damage ?? 60) + bonus + growDamage
  const head = marker(from)
  const headEntity = head?.entity()
  const fly = play(throwFx, from, {
    points: { 2: { x: throwSpeed * 1.2, y: 0, z: 0 } },
    ...(headEntity !== undefined ? { follow: { 1: headEntity } } : {}),
  })
  const flight = Math.max(0.1, distance(from, goal) / throwSpeed)
  const dir = flat(sub(goal, from))
  const { player, team } = ctx
  sound(ctx.pawn.entity, dotaSound('Hero_Tiny.Tree.Throw', 'Lash.A4.Death.Slam.Throw'))
  drop(ctx.hero, ctx.now)
  ctx.hero.startCooldown('tree_grab', cooldown)
  let t = 0
  addTicker((_now, dt) => {
    t += dt
    // Follow the aimed enemy as it moves, as Dota's tree tracks its target.
    const live: Target | undefined = aimed ? findTarget(team, aimed.entity) : undefined
    const end = live ? chest(live) : goal
    const k = Math.min(1, t / flight)
    head?.move(add(from, scale(sub(end, from), k)))
    if (k < 1) return true
    fly.remove()
    head?.remove()
    if (live) hurt(player, live.entity, amount, 'Tree Throw')
    splash(ctx, end, live?.entity, amount, dir)
    sound(live?.entity ?? player.pawn()?.entity, dotaSound('Hero_Tiny_Tree.Impact', 'Wood.Crate.Break'))
    return false
  })
  return true
}

export const treeGrab: SimpleSpell = {
  id: 'tree_grab',
  name: 'Tree Grab',
  short: `Hold a tree for ${attacks} attacks: +${bonus} damage, full splash around each hit. Press again to throw it (up to ${throwRange}).`,
  cooldown,
  manualCooldown: true,
  color: '#7fae5a',
  icon: dotaIcon('tiny_tree_grab'),
  recast: (ctx) => treeOf(ctx.hero).left > 0,
  cast(ctx) {
    const tree = treeOf(ctx.hero)
    if (tree.left > 0) {
      ctx.playAnim('tiny_04_tree_throw', 0.7)
      return treeThrow(ctx)
    }
    tree.left = attacks
    ctx.hero.swapModel(treeLook, ctx.now)
    ctx.hero.setAttackAnims(['tiny_04_attack1_tree'])
    ctx.playAnim('tiny_04_grab_tree', 0.7)
    sound(ctx.pawn.entity, dotaSound('Hero_Tiny.Tree.Grab', 'Wood.Prop.Impact'))
    // The cooldown starts at the grab; a throw while it runs is the recast.
    ctx.hero.startCooldown('tree_grab', cooldown)
    return true
  },
  frame(ctx) {
    const tree = treeOf(ctx.hero)
    if (tree.left > 0) ctx.hero.note('tree_grab', `tree ${tree.left}`)
  },
  modifyAttack(amount, _target, ctx) {
    const tree = treeOf(ctx.hero)
    if (tree.left <= 0) return amount
    // Grow adds its damage after this (it's the next spell), and the splash is the whole blow.
    tree.blow = amount + bonus + growDamage
    return amount + bonus
  },
  attackHit(target, ctx) {
    const tree = treeOf(ctx.hero)
    if (tree.left <= 0) return
    splash(ctx, target.position, target.entity, tree.blow, flat(sub(target.position, ctx.pawn.position)))
    sound(target.entity, dotaSound('Hero_Tiny_Tree.Impact', 'Wood.Prop.Impact'))
    if (--tree.left <= 0) drop(ctx.hero, ctx.now)
  },
  died(hero, now) {
    drop(hero, now)
  },
  dispose(hero) {
    treeOf(hero).left = 0
  },
}
