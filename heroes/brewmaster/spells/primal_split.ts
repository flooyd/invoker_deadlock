// Primal Split: Brewmaster splits into his elemental spirits. You become the
// Earth spirit (his model and attacks, and you take less damage), while the
// Storm, Fire and Void spirits appear beside you and fight on their own. When
// the split ends, or you die, the spirits vanish and Brewmaster returns.
// Dota's top level: 24 s, 120 s cooldown. Each spirit plays
// PrimalSplit.Spawn as it appears, and the return plays PrimalSplit.Return.
import { dotaSound } from '../../../core/dotasound'
import { groundAt } from '../../../core/aim'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { add, flat, rotateFlat, scale, yawOf } from '../../../core/math'
import { dotaModels } from '../../../core/models.gen'
import { removeUnit, spawnUnit, unitOf } from '../../../mobs/ai'
import { kinds } from '../../../mobs/kinds'
import { dotaIcon } from '../../../hud/icons'
import { dotaLook, type HeroRuntime, type SimpleSpell, type SimpleSpellContext } from '../../simple'

const seconds = 24
const spawnSound = dotaSound('Hero_Brewmaster.PrimalSplit.Spawn', '')
const returnSound = dotaSound('Hero_Brewmaster.PrimalSplit.Return', '')
/** earthArmor: the Earth spirit takes this share of damage. */
const earthArmor = 0.6
/** earthLook is made at load so its model is precached. */
const earthLook = dotaLook('brewmaster_earthspirit')
const split = dotaFx('particles/units/heroes/hero_brewmaster/brewmaster_primal_split.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const spirits = [
  { kind: kinds.brewStorm, side: 70 },
  { kind: kinds.brewFire, side: -70 },
  { kind: kinds.brewVoid, side: 180 },
] as const

interface SplitState {
  until: number
  units: number[]
}

function stateOf(hero: HeroRuntime): SplitState {
  return hero.state<SplitState>('split', () => ({ until: 0, units: [] }))
}

function endSplit(hero: HeroRuntime, now: number): void {
  const s = stateOf(hero)
  if (s.until === 0) return
  s.until = 0
  for (const e of s.units) {
    const u = unitOf(e)
    if (u) removeUnit(u)
  }
  s.units = []
  hero.swapModel(undefined, now)
  hero.setAttackAnims(undefined)
  hero.note('primal_split', undefined)
  const pawn = hero.player.pawn()
  if (pawn) {
    play(split, pawn.position, { points: { 1: pawn.position }, seconds: 2 })
    sound(pawn.entity, returnSound)
  }
}

export const primalSplit: SimpleSpell = {
  id: 'primal_split',
  name: 'Primal Split',
  short: `${seconds}s: you become Earth (tanky); Storm, Fire and Void fight beside you.`,
  cooldown: 120,
  color: '#ffb347',
  icon: dotaIcon('brewmaster_primal_split'),
  anim: 'Primal_Split_anim',
  animSeconds: 0.5,
  cast(ctx: SimpleSpellContext) {
    const s = stateOf(ctx.hero)
    if (s.until > ctx.now) return 'Already split'
    const at = ctx.pawn.position
    play(split, at, { points: { 1: at }, seconds: 2 })
    sound(ctx.pawn.entity, dotaSound('Hero_Brewmaster.PrimalSplit.Cast', 'Warden.RiotProtocol.Cast', 'ult'))
    const facing = flat(ctx.aim(500).dir)
    for (const { kind, side } of spirits) {
      const spot = groundAt(add(at, scale(rotateFlat(facing, side), 130)))
      const u = spawnUnit(kind, ctx.team, spot, { owner: ctx.player, seconds, yaw: yawOf(facing) })
      if (u) {
        s.units.push(u.npc.entity)
        sound(u.npc.entity, spawnSound)
      }
    }
    s.until = ctx.now + seconds
    // You are the Earth spirit now.
    ctx.hero.swapModel(earthLook, ctx.now)
    ctx.hero.setAttackAnims(dotaModels.brewmaster_earthspirit.attacks)
    return true
  },
  frame(ctx) {
    const s = stateOf(ctx.hero)
    if (s.until === 0) return
    if (ctx.now >= s.until) {
      endSplit(ctx.hero, ctx.now)
      return
    }
    ctx.hero.note('primal_split', `split ${(s.until - ctx.now).toFixed(0)}s`)
  },
  incoming(amount, _hit, ctx) {
    return stateOf(ctx.hero).until > ctx.now ? amount * earthArmor : amount
  },
  died(hero, now) {
    endSplit(hero, now)
  },
  dispose(hero) {
    endSplit(hero, 0)
  },
}
