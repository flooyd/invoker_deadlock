// Divided We Stand: Meepo is never alone. Three more Meepos stand with him
// from the moment he appears: they fight on their own (his swing and
// Ransack), walk after him when nothing is near, throw Earthbind at enemies
// close to them and Poof with him. Tab takes over one of them
// (core/control.ts). Pressing the key calls back the ones that fell.
//
// Dota's top level: a passive, 3 clones (4 with the old Scepter) that are
// full heroes sharing his items, with their own cooldowns, and if any Meepo
// dies they all die. The mod's clones are units on the mob AI
// (mobs/kinds.ts `meepoClone`, 900 health), so the key exists to bring back
// fallen ones (30 s), and a clone's death costs only that clone. They leave
// when Meepo dies and return when he respawns. The look is Dota's
// meepo_divide_we_stand flying from him to each new Meepo, and Poof's
// landing burst where it stands, with Poof.End.
import type { Vector } from 'modlock'

import { floorAt } from '../../../core/aim'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { homing } from '../../../core/homing'
import { add, flat, flatDistance, rotateFlat, scale, yawOf } from '../../../core/math'
import { inRadius } from '../../../core/targeting'
import { removeUnit, spawnUnit, type Unit, unitOf } from '../../../mobs/ai'
import { kinds } from '../../../mobs/kinds'
import { dotaIcon } from '../../../hud/icons'
import { chest } from '../../common'
import type { HeroRuntime, SimpleSpell, SimpleSpellContext } from '../../simple'
import { throwNet } from './earthbind'

const count = 3
const netEvery = 10
const netReach = 800
/** lost is how far a clone may fall behind before it pops back beside Meepo. */
const lost = 3500
const link = dotaFx('particles/units/heroes/hero_meepo/meepo_divide_we_stand.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const arrive = dotaOnly('particles/units/heroes/hero_meepo/meepo_poof_end.vpcf')
const arriveSound = dotaSound('Hero_Meepo.Poof.End00', '')

interface Clones {
  units: number[]
  /** up is whether they were called since he appeared (they come by themselves once). */
  up: boolean
  nextNet: Map<number, number>
}

function clonesOf(hero: HeroRuntime): Clones {
  return hero.state<Clones>('divided_we_stand', () => ({ units: [], up: false, nextNet: new Map() }))
}

/** meepos are Meepo's living clones (Poof takes them along). */
export function meepos(hero: HeroRuntime): Unit[] {
  const c = clonesOf(hero)
  const live = c.units.map((e) => unitOf(e)).filter((u): u is Unit => u !== undefined && u.diedAt === 0)
  c.units = live.map((u) => u.npc.entity)
  return live
}

/** spotBeside is a floor point around center, the i-th of a ring. */
export function spotBeside(center: Vector, facing: Vector, i: number, reach = 130): Vector {
  const guess = add(center, scale(rotateFlat(facing, 90 + i * 90), reach))
  return floorAt(guess, 150, 300) ?? guess
}

function dismiss(hero: HeroRuntime): void {
  const c = clonesOf(hero)
  for (const e of c.units) {
    const u = unitOf(e)
    if (u) removeUnit(u)
  }
  c.units = []
  c.nextNet.clear()
  hero.note('divided_we_stand', undefined)
}

/** call brings the missing Meepos to his side; how many came. */
function call(ctx: SimpleSpellContext): number {
  const c = clonesOf(ctx.hero)
  const have = meepos(ctx.hero).length
  const missing = count - have
  const facing = flat(ctx.aim(300).dir)
  const from = chest(ctx.pawn)
  let came = 0
  for (let i = 0; i < missing; i++) {
    const at = spotBeside(ctx.pawn.position, facing, have + i)
    const u = spawnUnit(kinds.meepoClone, ctx.team, at, { owner: ctx.player, yaw: yawOf(facing) })
    if (!u) continue
    c.units.push(u.npc.entity)
    // Stagger their nets so they don't all throw at once.
    c.nextNet.set(u.npc.entity, ctx.now + 3 + c.units.length * 2)
    homing({ fx: link, from, target: u.npc.entity, team: -1, speed: 1200, arrive: () => {} })
    playIf(arrive, at, { seconds: 2 })
    sound(u.npc.entity, arriveSound)
    came++
  }
  return came
}

export const dividedWeStand: SimpleSpell = {
  id: 'divided_we_stand',
  name: 'Divided We Stand',
  short: `${count} more Meepos fight beside you (Tab takes one over). Press to call back the fallen.`,
  cooldown: 30,
  color: '#ffb02e',
  icon: dotaIcon('meepo_divided_we_stand'),
  anim: 'poof_end_anim',
  animSeconds: 0.5,
  cast(ctx) {
    if (meepos(ctx.hero).length >= count) return 'All your Meepos stand'
    return call(ctx) > 0 ? true : 'The Meepos could not come'
  },
  frame(ctx) {
    const c = clonesOf(ctx.hero)
    // Passive, as in Dota: they come with him, and again after each respawn.
    if (!c.up) {
      c.up = true
      call(ctx)
    }
    const live = meepos(ctx.hero)
    ctx.hero.note('divided_we_stand', `${live.length + 1}/${count + 1}`)
    for (const u of live) {
      if (flatDistance(u.position, ctx.pawn.position) > lost) {
        const at = spotBeside(ctx.pawn.position, flat(ctx.aim(300).dir), live.indexOf(u))
        u.position = at
        u.npc.move(at, { pitch: 0, yaw: u.yaw, roll: 0 })
        play(arrive ?? link, at, { seconds: 2 })
      }
      // Each clone's own Earthbind, at the nearest enemy close to it.
      if (ctx.now < (c.nextNet.get(u.npc.entity) ?? 0)) continue
      const prey = inRadius(ctx.team, u.position, netReach)[0]
      if (!prey) continue
      c.nextNet.set(u.npc.entity, ctx.now + netEvery)
      u.puppet?.play('earthbind_anim', 0.5, ctx.now)
      throwNet(ctx.team, add(u.position, { x: 0, y: 0, z: 62 }), prey.position, u.puppet?.entity ?? u.npc.entity)
    }
  },
  died(hero) {
    dismiss(hero)
    clonesOf(hero).up = false
  },
  dispose(hero) {
    dismiss(hero)
  },
}
