// Death Pact: Clinkz consumes an enemy creep or one of his own Skeleton
// Archers within 700 and takes its life: +400 health for 45 s. Two charges.
// It doesn't break Skeleton Walk.
//
// Dota's top level: 700 range, +400 max and current health for 45 s, 2
// charges, one back every 40 s (25 here); creeps up to level 6, never heroes.
// Deadlock's max health can't be raised for a while, so the 400 is a pool
// that takes damage before his health does, as the extra health would, and
// is gone when the 45 s end. It takes the game's hits (incoming) and the
// mod's own (a hit filter, as Kraken Shell does: those never reach incoming). The creep under the crosshair (or one of his
// archers) is taken first, else the nearest one in reach. The look is Dota's
// clinkz_death_pact from the victim (CP0) to him (CP1, the model the flames
// fly to) and clinkz_death_pact_buff on him while the health lasts, with
// DeathPact.Cast and DeathPact.
import type { Vector } from 'modlock'

import { now } from '../../../core/clock'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { addHitFilter } from '../../../core/hits'
import { add, scale, segmentDistance } from '../../../core/math'
import { enemiesOf } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { vitals } from '../../common'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell, SimpleSpellContext } from '../../simple'
import { bonesOf, dropArcher, liveArchers } from '../archers'

const range = 700
const health = 400
const seconds = 45
const maxCharges = 2
const recharge = 25
const H = 'particles/units/heroes/hero_clinkz/'
const pact = dotaFx(`${H}clinkz_death_pact.vpcf`, 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const buff = dotaOnly(`${H}clinkz_death_pact_buff.vpcf`)
const SOUND = {
  cast: dotaSound('Hero_Clinkz.DeathPact.Cast', 'Abrams.Melee.Swing'),
  take: dotaSound('Hero_Clinkz.DeathPact', 'Damage.Receive.Poison'),
}

interface Pact {
  left: number
  /** next is when the next charge comes back (0: all full). */
  next: number
  /** pool is the health still to be lost before his own, until. */
  pool: number
  until: number
  fx?: Played
}

function pactOf(hero: HeroRuntime): Pact {
  return hero.state<Pact>('death_pact', () => ({ left: maxCharges, next: 0, pool: 0, until: 0 }))
}

/** pacts are the Clinkzes alive now, by pawn: the hit filter reads them. */
const pacts = new Map<number, { pact: Pact; seen: number }>()

/** soak takes amount out of the pool; what's left reaches his health. */
function soak(p: Pact, amount: number): number {
  if (p.until === 0 || p.pool <= 0) return amount
  const taken = Math.min(p.pool, amount)
  p.pool -= taken
  return amount - taken
}

addHitFilter((victim, amount) => {
  const w = pacts.get(victim)
  if (!w || now() - w.seen > 0.5) return amount
  return soak(w.pact, amount)
})

function lapse(hero: HeroRuntime): void {
  const p = pactOf(hero)
  p.pool = 0
  p.until = 0
  p.fx?.remove()
  p.fx = undefined
}

interface Meal {
  entity: number
  position: Vector
  archer: boolean
}

/** meal is the creep or archer under the crosshair within range, else the nearest one in reach. */
function meal(ctx: SimpleSpellContext): Meal | undefined {
  const me = ctx.pawn.position
  const reach = range * 1.15 + 60
  const all: Meal[] = [
    ...liveArchers(ctx.hero).map((a) => ({ entity: a.entity, position: a.at, archer: true })),
    ...enemiesOf(ctx.team)
      .filter((t) => t.kind !== 'hero')
      .map((t) => ({ entity: t.entity, position: t.position, archer: false })),
  ].filter((m) => Math.hypot(m.position.x - me.x, m.position.y - me.y) <= reach)
  if (all.length === 0) return undefined
  const a = ctx.aim(reach + 500)
  const end = add(a.origin, scale(a.dir, reach + 600))
  let best: Meal | undefined
  let bestD = 110
  for (const m of all) {
    const { d, t } = segmentDistance({ ...m.position, z: m.position.z + 50 }, a.origin, end)
    if (t > 0 && d < bestD) {
      best = m
      bestD = d
    }
  }
  if (best) return best
  return all.sort((x, y) => Math.hypot(x.position.x - me.x, x.position.y - me.y) - Math.hypot(y.position.x - me.x, y.position.y - me.y))[0]
}

export const deathPact: SimpleSpell = {
  id: 'death_pact',
  name: 'Death Pact',
  short: `${maxCharges} charges: consume a creep or your archer within ${range}u for +${health} health (${seconds}s).`,
  cooldown: recharge,
  manualCooldown: true,
  color: '#e0602a',
  icon: dotaIcon('clinkz_death_pact'),
  anim: 'death_pact_anim',
  animSeconds: 0.3,
  cast(ctx) {
    const p = pactOf(ctx.hero)
    if (p.left <= 0) return `Death Pact: no charges (${Math.max(0, p.next - ctx.now).toFixed(1)}s)`
    const m = meal(ctx)
    if (!m) return 'Death Pact: no creep or archer within reach'
    p.left--
    if (p.next === 0) p.next = ctx.now + recharge
    if (p.left === 0) ctx.hero.startCooldown('death_pact', p.next - ctx.now)
    const body = ctx.hero.look?.modelEntity ?? ctx.pawn.entity
    play(pact, m.position, { follow: { 1: body }, seconds: 2 })
    sound(ctx.pawn.entity, SOUND.cast)
    sound(ctx.pawn.entity, SOUND.take)
    if (m.archer) dropArcher(bonesOf(ctx.hero), m.entity)
    else hurt(ctx.player, m.entity, Math.max(1, vitals(m.entity)?.health ?? 1000), 'Death Pact')
    // A new pact replaces the old one, as in Dota.
    lapse(ctx.hero)
    p.pool = health
    p.until = ctx.now + seconds
    p.fx = playIf(buff, ctx.pawn.position, { parent: body })
    return true
  },
  frame(ctx) {
    const p = pactOf(ctx.hero)
    pacts.set(ctx.pawn.entity, { pact: p, seen: ctx.now })
    if (p.next > 0 && ctx.now >= p.next) {
      p.left = Math.min(maxCharges, p.left + 1)
      p.next = p.left < maxCharges ? ctx.now + recharge : 0
    }
    if (p.until > 0 && (ctx.now >= p.until || p.pool <= 0)) lapse(ctx.hero)
    const charges = `${p.left} charge${p.left === 1 ? '' : 's'}`
    ctx.hero.note('death_pact', p.until > 0 ? `+${Math.ceil(p.pool)} · ${charges}` : charges)
  },
  incoming(amount, _hit, ctx) {
    return soak(pactOf(ctx.hero), amount)
  },
  died(hero) {
    lapse(hero)
  },
  dispose(hero) {
    lapse(hero)
  },
}
