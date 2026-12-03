// Tempest Double: Arc Warden splits off an electric copy of himself beside
// him for 20 s. The copy fights on its own: it shoots the nearest enemy with
// his own attack and calls a Spark Wraith on one every 4 s.
//
// Dota's top level: an exact, player-controlled copy for 24 s with all his
// spells and items, 50 s cooldown (45 here). The mod's split units are AI
// allies (Primal Split's spirits), so the copy is a ranged fighter on the
// mob AI (mobs/kinds.ts `tempestDouble`, his model, shot and sounds) and this
// spell casts its wraiths for it. The look is Dota's arc_warden_tempest_cast
// where it appears and arc_warden_tempest_buff on it, with TempestDouble.
import { floorAt } from '../../../core/aim'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { add, flat, rotateFlat, scale, yawOf } from '../../../core/math'
import { inRadius } from '../../../core/targeting'
import { removeUnit, spawnUnit, unitOf } from '../../../mobs/ai'
import { kinds } from '../../../mobs/kinds'
import { dotaIcon } from '../../../hud/icons'
import type { HeroRuntime, SimpleSpell } from '../../simple'
import { callWraith } from './spark_wraith'

const seconds = 20
const wraithEvery = 4
const wraithReach = 1200
const split = dotaFx('particles/units/heroes/hero_arc_warden/arc_warden_tempest_cast.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const splitSound = dotaSound('Hero_ArcWarden.TempestDouble', 'Abrams.Melee.Swing', 'ult')

interface DoubleState {
  copy?: number
  until: number
  nextWraith: number
}

function doubleOf(hero: HeroRuntime): DoubleState {
  return hero.state<DoubleState>('tempest_double', () => ({ until: 0, nextWraith: 0 }))
}

function dismiss(hero: HeroRuntime): void {
  const d = doubleOf(hero)
  const u = d.copy !== undefined ? unitOf(d.copy) : undefined
  if (u) removeUnit(u)
  d.copy = undefined
  d.until = 0
  hero.note('tempest_double', undefined)
}

export const tempestDouble: SimpleSpell = {
  id: 'tempest_double',
  name: 'Tempest Double',
  short: `An electric copy of you fights beside you for ${seconds}s, shooting your attack and calling a Spark Wraith every ${wraithEvery}s.`,
  cooldown: 45,
  color: '#4a8cff',
  icon: dotaIcon('arc_warden_tempest_double'),
  anim: 'aw_cast4_tempest_double',
  animSeconds: 0.5,
  cast(ctx) {
    dismiss(ctx.hero)
    const facing = flat(ctx.aim(300).dir)
    const guess = add(ctx.pawn.position, scale(rotateFlat(facing, 70), 130))
    const at = floorAt(guess, 150, 300) ?? guess
    const u = spawnUnit(kinds.tempestDouble, ctx.team, at, { owner: ctx.player, seconds, yaw: yawOf(facing) })
    if (!u) return 'The double could not appear here'
    const d = doubleOf(ctx.hero)
    d.copy = u.npc.entity
    d.until = ctx.now + seconds
    d.nextWraith = ctx.now + 1.5
    play(split, at, { points: { 3: at }, seconds: 2 })
    sound(ctx.pawn.entity, splitSound)
    return true
  },
  frame(ctx) {
    const d = doubleOf(ctx.hero)
    if (d.copy === undefined) return
    const u = unitOf(d.copy)
    if (!u || ctx.now >= d.until) return dismiss(ctx.hero)
    ctx.hero.note('tempest_double', `${Math.ceil(d.until - ctx.now)}s`)
    if (ctx.now < d.nextWraith) return
    d.nextWraith = ctx.now + wraithEvery
    const here = u.position
    const prey = inRadius(ctx.team, here, wraithReach)[0]
    if (prey) callWraith(ctx.player, ctx.team, prey.position, ctx.now)
  },
  died(hero) {
    dismiss(hero)
  },
  dispose(hero) {
    dismiss(hero)
  },
}
