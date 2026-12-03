// Spawn Spiderlings: Broodmother spits her young into the enemy under the
// crosshair: 420 damage and a 45% slow for 4 s. If it dies in those 4 s,
// six spiderlings burst out of it and fight for her for 40 s.
//
// Dota's top level: 900 range, 420 damage, 45% slow, 4 s, 6 spiderlings of
// 325 health and 30.5 damage for 40 s, 7 s cooldown. The spiderlings are
// units on the mob AI (mobs/kinds.ts `spiderling`, Dota's spiderling model);
// at most 18 live at once (the oldest goes). The look is Dota's
// broodmother_web_cast flying to it (core/homing),
// broodmother_spiderlings_debuff on it while it carries them and
// broodmother_spiderlings_spawn where they hatch, with SpawnSpiderlingsCast,
// SpawnSpiderlingsImpact and SpawnSpiderlings.
import type { Player, Vector } from 'modlock'

import { floorAt } from '../../../core/aim'
import { now } from '../../../core/clock'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, Marks, playIf } from '../../../core/dotafx'
import { sound, soundAtPoint } from '../../../core/effects'
import { homing } from '../../../core/homing'
import { add } from '../../../core/math'
import { slow } from '../../../core/status'
import { findTarget } from '../../../core/targeting'
import { removeUnit, spawnUnit, unitOf } from '../../../mobs/ai'
import { kinds } from '../../../mobs/kinds'
import { dotaIcon } from '../../../hud/icons'
import { handOf, pickTarget, vitals } from '../../common'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const range = 900
const damage = 420
const seconds = 4
const slowFactor = 0.55
const count = 6
const life = 40
const maxSpiderlings = 18
const speed = 1200
const spit = dotaFx('particles/units/heroes/hero_broodmother/broodmother_web_cast.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const carrying = new Marks(dotaOnly('particles/units/heroes/hero_broodmother/broodmother_spiderlings_debuff.vpcf'), 0)
const hatch = dotaOnly('particles/units/heroes/hero_broodmother/broodmother_spiderlings_spawn.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Broodmother.SpawnSpiderlingsCast', 'Abrams.Melee.Swing', 'ult'),
  impact: dotaSound('Hero_Broodmother.SpawnSpiderlingsImpact', 'Damage.Send.Crit'),
  hatch: dotaSound('Hero_Broodmother.SpawnSpiderlings', ''),
}

interface Brood {
  /** infected units: when the spell ends on them, and where they were last seen. */
  infected: Map<number, { until: number; last: Vector }>
  /** spiderlings alive, oldest first. */
  young: number[]
}

function broodOf(hero: HeroRuntime): Brood {
  return hero.state<Brood>('spawn_spiderlings', () => ({ infected: new Map(), young: [] }))
}

function hatchAt(player: Player, team: number, b: Brood, at: Vector): void {
  playIf(hatch, at, { seconds: 2 })
  soundAtPoint(at, SOUND.hatch)
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2
    const guess = add(at, { x: Math.cos(a) * 70, y: Math.sin(a) * 70, z: 0 })
    const spot = floorAt(guess, 150, 300) ?? guess
    const u = spawnUnit(kinds.spiderling, team, spot, { owner: player, seconds: life, yaw: (a * 180) / Math.PI })
    if (u) b.young.push(u.npc.entity)
  }
  b.young = b.young.filter((e) => unitOf(e) !== undefined)
  while (b.young.length > maxSpiderlings) {
    const old = unitOf(b.young.shift() as number)
    if (old) removeUnit(old)
  }
}

function dismiss(hero: HeroRuntime): void {
  const b = broodOf(hero)
  for (const e of b.young) {
    const u = unitOf(e)
    if (u) removeUnit(u)
  }
  b.young = []
  b.infected.clear()
  carrying.clear()
}

export const spawnSpiderlings: SimpleSpell = {
  id: 'spawn_spiderlings',
  name: 'Spawn Spiderlings',
  short: `Infest an enemy: ${damage} and a ${Math.round((1 - slowFactor) * 100)}% slow for ${seconds}s; if it dies meanwhile, ${count} spiderlings hatch for you.`,
  cooldown: 7,
  color: '#556b2f',
  icon: dotaIcon('broodmother_spawn_spiderlings'),
  anim: 'broodmother_cast1_spawn_spiderlings_anim',
  animSeconds: 0.4,
  cast(ctx) {
    const target = pickTarget(ctx, range, 15)
    if (!target) return 'No enemy to infest'
    const { player, team, hero } = ctx
    sound(ctx.pawn.entity, SOUND.cast)
    homing({
      fx: spit,
      from: handOf(ctx),
      target: target.entity,
      team,
      speed,
      arrive(at, alive) {
        if (!alive) return
        const t = findTarget(team, target.entity)
        const until = now() + seconds
        sound(target.entity, SOUND.impact)
        broodOf(hero).infected.set(target.entity, { until, last: t?.position ?? at })
        carrying.mark(target.entity, t?.position ?? at, until)
        slow(target.entity, seconds, slowFactor)
        hurt(player, target.entity, damage, 'Spawn Spiderlings')
      },
    })
    return true
  },
  frame(ctx) {
    const b = broodOf(ctx.hero)
    carrying.sweep(ctx.now)
    for (const [entity, inf] of b.infected) {
      const t = findTarget(ctx.team, entity)
      const v = vitals(entity)
      const dead = !t || !v || v.health <= 0
      if (dead) {
        b.infected.delete(entity)
        carrying.drop(entity)
        if (ctx.now < inf.until + 0.1) hatchAt(ctx.player, ctx.team, b, inf.last)
        continue
      }
      inf.last = t.position
      if (ctx.now >= inf.until) b.infected.delete(entity)
    }
    b.young = b.young.filter((e) => unitOf(e) !== undefined)
    ctx.hero.note('spawn_spiderlings', b.young.length ? `${b.young.length}` : undefined)
  },
  dispose(hero) {
    dismiss(hero)
  },
}
