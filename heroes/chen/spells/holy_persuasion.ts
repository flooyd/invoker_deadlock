// Holy Persuasion: Chen converts the enemy creep under the crosshair: it
// fights for him from then on, up to 4 at a time (a fifth releases the
// oldest). Cast with no creep under the crosshair, it calls his creeps to
// his side after 3 s.
//
// Dota's top level: 600 range, 4 creeps, creep level 6 at most, 25%..100% of
// the bounty, his own creeps recalled after 3 s (broken by hero damage), 15
// s cooldown (8 here, as the mod has few creeps to spare). Any mob or lane
// creep can be persuaded, never a hero. A persuaded creep is a new unit of
// the same kind on his side, mortal (the lane creeps are immortal practice
// targets; mobs/creeps.ts sends a fresh one to the lane), with Dota's lane
// creep health (550 melee, 300 ranged) or its own if lower. The look is
// Dota's chen_holy_persuasion on the convert and chen_teleport on recalled
// creeps, with HolyPersuasionCast, HolyPersuasionEnemy, TeleportOut and
// TeleportIn.
import { after } from 'modlock'

import { floorAt } from '../../../core/aim'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { add } from '../../../core/math'
import { enemiesOf, type Target } from '../../../core/targeting'
import { removeUnit, spawnUnit, unitOf, type UnitKind } from '../../../mobs/ai'
import { dotaIcon } from '../../../hud/icons'
import { placeAt } from '../../common'
import type { HeroRuntime, SimpleSpell, SimpleSpellContext } from '../../simple'

const range = 600
const tolerance = 15
const maxCreeps = 4
const recallDelay = 3
const glow = dotaFx('particles/units/heroes/hero_chen/chen_holy_persuasion.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const port = dotaOnly('particles/units/heroes/hero_chen/chen_teleport.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Chen.HolyPersuasionCast', 'Abrams.Melee.Swing'),
  convert: dotaSound('Hero_Chen.HolyPersuasionEnemy', 'Damage.Send.Crit'),
  out: dotaSound('Hero_Chen.TeleportOut', ''),
  in: dotaSound('Hero_Chen.TeleportIn', ''),
}

/** converted kinds, one per original kind: the same unit on Chen's side, mortal. */
const persuadedKinds = new Map<string, UnitKind>()

function persuadedKind(kind: UnitKind): UnitKind {
  let k = persuadedKinds.get(kind.id)
  if (!k) {
    const health = Math.min(kind.health, kind.projectile ? 300 : 550)
    k = { ...kind, id: `persuaded_${kind.id}`, immortal: false, health, fightsUnits: true }
    persuadedKinds.set(kind.id, k)
  }
  return k
}

function flockOf(hero: HeroRuntime): { units: number[]; recallAt: number } {
  return hero.state('holy_persuasion', () => ({ units: [] as number[], recallAt: 0 }))
}

/** creeps are Chen's living converts (Hand of God and Divine Favor reach them). */
export function creeps(hero: HeroRuntime): number[] {
  const f = flockOf(hero)
  f.units = f.units.filter((e) => unitOf(e) !== undefined)
  return f.units
}

/** creepUnder is the enemy unit (never a hero) nearest the crosshair line within range. */
function creepUnder(ctx: SimpleSpellContext): Target | undefined {
  const a = ctx.aim(range + 200)
  const eye = ctx.pawn.eyePosition
  const cos = Math.cos((tolerance * Math.PI) / 180)
  let best: Target | undefined
  let bestDist = Infinity
  for (const t of enemiesOf(ctx.team)) {
    if (t.kind !== 'mob' || !unitOf(t.entity)) continue
    const to = { x: t.position.x - eye.x, y: t.position.y - eye.y, z: t.position.z + 40 - eye.z }
    const dist = Math.hypot(to.x, to.y, to.z)
    if (dist > range || dist < 1) continue
    const c = (to.x * a.dir.x + to.y * a.dir.y + to.z * a.dir.z) / dist
    const direct = a.entity === t.entity
    if ((direct || c >= cos) && dist < bestDist) {
      best = t
      bestDist = dist
    }
  }
  return best
}

function recall(ctx: SimpleSpellContext): true | string {
  const mine = creeps(ctx.hero)
  if (mine.length === 0) return 'No creep to persuade'
  const f = flockOf(ctx.hero)
  f.recallAt = ctx.now + recallDelay
  const { player, hero } = ctx
  for (const e of mine) {
    const u = unitOf(e)
    if (!u) continue
    playIf(port, u.position, { parent: e, points: { 1: ctx.pawn.position }, seconds: recallDelay })
    sound(e, SOUND.out)
  }
  after(recallDelay, () => {
    const pawn = player.pawn()
    if (!pawn || pawn.health <= 0 || flockOf(hero).recallAt === 0) return
    flockOf(hero).recallAt = 0
    creeps(hero).forEach((e, i) => {
      const a = (i / Math.max(1, creeps(hero).length)) * Math.PI * 2
      const guess = add(pawn.position, { x: Math.cos(a) * 120, y: Math.sin(a) * 120, z: 0 })
      const spot = floorAt(guess, 150, 300) ?? guess
      placeAt(e, spot)
      sound(e, SOUND.in)
    })
  })
  return true
}

export const holyPersuasion: SimpleSpell = {
  id: 'holy_persuasion',
  name: 'Holy Persuasion',
  short: `Convert the enemy creep under the crosshair to your side (up to ${maxCreeps}); with none there, call your creeps to you after ${recallDelay}s.`,
  cooldown: 8,
  color: '#fffacd',
  icon: dotaIcon('chen_holy_persuasion'),
  anim: 'cast4_holypersuasion_anim',
  animSeconds: 0.4,
  cast(ctx) {
    const target = creepUnder(ctx)
    if (!target) return recall(ctx)
    const old = unitOf(target.entity)
    if (!old) return 'No creep to persuade'
    const kind = persuadedKind(old.kind)
    const at = old.position
    const yaw = old.yaw
    removeUnit(old)
    const u = spawnUnit(kind, ctx.team, at, { owner: ctx.player, yaw })
    if (!u) return 'The creep resisted'
    sound(ctx.pawn.entity, SOUND.cast)
    sound(u.npc.entity, SOUND.convert)
    play(glow, at, { parent: u.npc.entity, points: { 1: at }, seconds: 2 })
    const f = flockOf(ctx.hero)
    f.units = creeps(ctx.hero)
    f.units.push(u.npc.entity)
    while (f.units.length > maxCreeps) {
      const freed = unitOf(f.units.shift() as number)
      if (freed) removeUnit(freed)
    }
    return true
  },
  frame(ctx) {
    const n = creeps(ctx.hero).length
    ctx.hero.note('holy_persuasion', n ? `${n}` : undefined)
  },
  dispose(hero) {
    for (const e of creeps(hero)) {
      const u = unitOf(e)
      if (u) removeUnit(u)
    }
    flockOf(hero).units = []
  },
}
