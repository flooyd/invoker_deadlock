// Phantasm: Chaos Knight purges himself and calls three phantasmal copies
// from other dimensions. They fight beside him for 30 s, hit as hard as he
// does, and fall quickly.
//
// Dota's top level: 3 illusions, 30 s, 100% damage dealt, 350% taken, a
// basic dispel on him, 75 s cooldown (60 here). The copies are units on the
// mob AI (mobs/kinds.ts `phantasm`: his model, swing and sounds, 600
// health); calling again replaces them. Reality Rift pulls them along. The
// look is Dota's chaos_knight_phantasm on him as they split off, with
// Phantasm.
import { floorAt } from '../../../core/aim'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { add, flat, rotateFlat, scale, yawOf } from '../../../core/math'
import { cleanse } from '../../../core/status'
import { removeUnit, spawnUnit, unitOf } from '../../../mobs/ai'
import { kinds } from '../../../mobs/kinds'
import { dotaIcon } from '../../../hud/icons'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const seconds = 30
const count = 3
const split = dotaFx('particles/units/heroes/hero_chaos_knight/chaos_knight_phantasm.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const splitSound = dotaSound('Hero_ChaosKnight.Phantasm', 'Abrams.Melee.Swing', 'ult')

function copiesOf(hero: HeroRuntime): { units: number[] } {
  return hero.state<{ units: number[] }>('phantasm', () => ({ units: [] }))
}

/** phantasms are Chaos Knight's living copies (Reality Rift pulls them). */
export function phantasms(hero: HeroRuntime): number[] {
  const c = copiesOf(hero)
  c.units = c.units.filter((e) => unitOf(e) !== undefined)
  return c.units
}

function dismiss(hero: HeroRuntime): void {
  for (const e of copiesOf(hero).units) {
    const u = unitOf(e)
    if (u) removeUnit(u)
  }
  copiesOf(hero).units = []
  hero.note('phantasm', undefined)
}

export const phantasm: SimpleSpell = {
  id: 'phantasm',
  name: 'Phantasm',
  short: `Purge yourself and call ${count} copies that fight beside you for ${seconds}s.`,
  cooldown: 60,
  color: '#7a3cff',
  icon: dotaIcon('chaos_knight_phantasm'),
  anim: 'phantasm_anim',
  animSeconds: 0.5,
  cast(ctx) {
    dismiss(ctx.hero)
    cleanse(ctx.pawn.entity)
    play(split, ctx.pawn.position, { parent: ctx.pawn.entity, seconds: 2 })
    sound(ctx.pawn.entity, splitSound)
    const facing = flat(ctx.aim(300).dir)
    const c = copiesOf(ctx.hero)
    for (let i = 0; i < count; i++) {
      const guess = add(ctx.pawn.position, scale(rotateFlat(facing, 90 + i * 90), 140))
      const at = floorAt(guess, 150, 300) ?? guess
      const u = spawnUnit(kinds.phantasm, ctx.team, at, { owner: ctx.player, seconds, yaw: yawOf(facing) })
      if (u) c.units.push(u.npc.entity)
    }
    return c.units.length ? true : 'The phantasms could not come'
  },
  frame(ctx) {
    const n = phantasms(ctx.hero).length
    ctx.hero.note('phantasm', n ? `${n}` : undefined)
  },
  died(hero) {
    dismiss(hero)
  },
  dispose(hero) {
    dismiss(hero)
  },
}
