// Clinkz's Skeleton Archers and the state his spells share.
//
// Dota (clinkz_wind_walk at level 3, the innate clinkz_bone_and_arrow): when
// Skeleton Walk ends, 4 Skeleton Archers rise 150-250 around him for 30 s.
// They are immobile, die to 2 hero hits, shoot whatever is in Clinkz's attack
// range every 1.6 s for 20% of his damage, and fire Searing Arrows (50% of
// its bonus) while it's on. Strafe gives those within 1200 40% of its attack
// speed and its +200 range.
//
// Here an archer is a scripted unit (mobs/ai.ts) with speed 0 and Dota's own
// clinkz_archer model; its kind is made per Clinkz, with getters, so Strafe
// and Searing Arrows change its pace, reach and arrow while they last. 120
// health stands in for 2 pips (a few Deadlock bullets or two hero blows).
// Clinkz's Dota damage is 47 at level one: 20% of a mid-game 75 is 15.
import { floorAt } from '../../core/aim'
import { dotaSound } from '../../core/dotasound'
import { dotaFx, dotaOnly, playIf } from '../../core/dotafx'
import { soundAtPoint } from '../../core/effects'
import { add, flat, rotateFlat, scale, yawOf } from '../../core/math'
import { dotaPuppet } from '../../core/puppet'
import { removeUnit, spawnUnit, unitOf, type UnitKind } from '../../mobs/ai'
import { hurt } from '../spell'
import type { HeroRuntime, SimpleSpellContext } from '../simple'

export const archerSeconds = 30
export const archerCount = 4
const archerHealth = 120
const archerDamage = 15
const archerInterval = 1.6
/** archerReach is how far an archer shoots: a shooter's 900 for Dota's 600. */
const archerReach = 900
/** strafeReach is Strafe's +200 range, given to archers. */
export const strafeReach = 200
/** strafeArcherPace: archers get 40% of Strafe's attack speed (2.1x here, +110%). */
export const strafeArcherPace = 1 + 1.1 * 0.4
export const strafeRadius = 1200
/** searingBonus is Searing Arrows' +65 on Clinkz's arrows; archers deal half. */
export const searingBonus = 65
const maxArchers = 8

const H = 'particles/units/heroes/hero_clinkz/'
const baseArrow = dotaFx(`${H}clinkz_base_attack.vpcf`, 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const searingArrow = dotaFx(`${H}clinkz_searing_arrow.vpcf`, 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const rise = dotaOnly(`${H}clinkz_burning_army_start.vpcf`)
const ARCHER_SOUND = {
  spawn: dotaSound('Hero_Clinkz.Skeleton_Archer.Spawn', ''),
  destroy: dotaSound('Hero_Clinkz.Skeleton_Archer.Destroy', ''),
  attack: dotaSound('Hero_Clinkz.Attack', ''),
  impact: dotaSound('Hero_Clinkz.ProjectileImpact', ''),
  searing: dotaSound('Hero_Clinkz.SearingArrows.Impact', ''),
}
const archerLook = dotaPuppet('clinkz_archer')

/** Bones is what Clinkz's spells share: Searing Arrows' autocast, Strafe's end, his archers. */
export interface Bones {
  searing: boolean
  strafeUntil: number
  /** archers are the live archers' entities and where they stand. */
  archers: { entity: number; at: import('modlock').Vector }[]
  kind: UnitKind
}

export function bonesOf(hero: HeroRuntime): Bones {
  return hero.state<Bones>('clinkz', () => {
    const b: Bones = { searing: true, strafeUntil: 0, archers: [], kind: undefined as unknown as UnitKind }
    const strafing = () => b.strafeUntil > 0
    const player = hero.player
    b.kind = {
      id: 'clinkz_archer',
      className: 'npc_trooper',
      unit: 'trooper_normal',
      health: archerHealth,
      speed: 0,
      get range() {
        return archerReach + (strafing() ? strafeReach : 0)
      },
      // An archer can't walk: it only picks foes it can already shoot.
      get aggro() {
        return (archerReach + (strafing() ? strafeReach : 0)) * 0.84
      },
      damage: archerDamage,
      get interval() {
        return archerInterval / (strafing() ? strafeArcherPace : 1)
      },
      scripted: true,
      windup: 0.3,
      chest: 60,
      swingSound: ARCHER_SOUND.attack,
      get projectile() {
        return { fly: b.searing ? searingArrow : baseArrow, speed: 2400, impactSound: b.searing ? ARCHER_SOUND.searing : ARCHER_SOUND.impact }
      },
      look: archerLook,
      onHit: (t) => {
        if (b.searing) hurt(player, t.entity, searingBonus / 2, 'Searing Arrows')
      },
    }
    return b
  })
}

/** raiseArchers stands count archers around Clinkz (Skeleton Walk's end). */
export function raiseArchers(ctx: SimpleSpellContext, count = archerCount): number {
  const b = bonesOf(ctx.hero)
  const facing = flat(ctx.aim(300).dir)
  let raised = 0
  for (let i = 0; i < count; i++) {
    // Spread in a fan around him, 150-250 out, the first ones to his front.
    const turn = (i % 2 === 0 ? 1 : -1) * (40 + Math.floor(i / 2) * 70) + (Math.random() * 20 - 10)
    const guess = add(ctx.pawn.position, scale(rotateFlat(facing, turn), 150 + Math.random() * 100))
    const at = floorAt(guess, 150, 300) ?? guess
    const u = spawnUnit(b.kind, ctx.team, at, { owner: ctx.player, seconds: archerSeconds, yaw: yawOf(facing) })
    if (!u) continue
    b.archers.push({ entity: u.npc.entity, at })
    playIf(rise, at, { seconds: 2 })
    raised++
  }
  if (raised > 0) soundAtPoint(ctx.pawn.position, ARCHER_SOUND.spawn)
  // Oldest first out past the cap.
  while (b.archers.length > maxArchers) dropArcher(b, b.archers[0].entity)
  return raised
}

/** liveArchers are the archers still standing (dead or expired ones are forgotten, with their crumble sound). */
export function liveArchers(hero: HeroRuntime): Bones['archers'] {
  const b = bonesOf(hero)
  b.archers = b.archers.filter((a) => {
    const u = unitOf(a.entity)
    if (u && u.diedAt === 0) return true
    soundAtPoint(a.at, ARCHER_SOUND.destroy)
    return false
  })
  return b.archers
}

/** dropArcher removes one archer now (Death Pact consumes it). */
export function dropArcher(b: Bones, entity: number): void {
  const u = unitOf(entity)
  if (u) removeUnit(u)
  const i = b.archers.findIndex((a) => a.entity === entity)
  if (i >= 0) {
    soundAtPoint(b.archers[i].at, ARCHER_SOUND.destroy)
    b.archers.splice(i, 1)
  }
}

/** dismissArchers removes them all (death, hero change). */
export function dismissArchers(hero: HeroRuntime): void {
  const b = bonesOf(hero)
  for (const a of [...b.archers]) dropArcher(b, a.entity)
}
