// Wall of Replica: Dark Seer raises a wall of warping light 1300 long at the
// crosshair, across his aim, for 30 s. Each enemy hero that touches it is
// slowed 40% for 1 s and takes 55, and the first time, a replica of it
// steps out of the wall to fight for Dark Seer until the wall falls.
//
// Dota's top level: 1000 cast range, 1300 wide, 30 s, 55 damage and a 40%
// slow for 1 s on touch, replicas deal 90% and take 200% damage and last
// while the wall stands, 0.2 s cast point, 80 s cooldown (60 here). Dota's
// vector targeting is the aim here: the wall stands across it, centered on
// the crosshair. A replica is a unit on the mob AI (heroes/dark_seer/replica.ts):
// the hero's own Dota model with a purple tint, its Dota attack, half its
// health; it follows Dark Seer. Only heroes are copied, as
// in Dota; a touch counts once a second per hero. The look is Dota's
// dark_seer_wall_of_replica along the wall and
// dark_seer_wall_of_replica_replicate where a replica is made, with
// Hero_Dark_Seer.Wall_of_Replica_Start and _lp (repeated).
import { after, pawns, type Vector } from 'modlock'

import { floorAt } from '../../../core/aim'
import { dotaSound, repeatSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { addTicker, marker, sound, soundAtPoint } from '../../../core/effects'
import { add, flat, rotateFlat, scale, sub, yawOf } from '../../../core/math'
import { lookOnPawn } from '../../../core/look'
import { slow } from '../../../core/status'
import { dotaIcon } from '../../../hud/icons'
import { removeUnit, spawnUnit, unitOf } from '../../../mobs/ai'
import { groundPoint } from '../../common'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell } from '../../simple'
import { replicaOf } from '../replica'

const range = 1000
const width = 1300
const seconds = 30
const damage = 55
const slowFactor = 0.6
const slowSeconds = 1
const castPoint = 0.2
/** touch is how near the wall's line a hero's feet count as touching it. */
const touch = 48
/** loopSeconds is Wall_of_Replica_lp's length, when it is played again. */
const loopSeconds = 6.2
const wallFx = dotaFx('particles/units/heroes/hero_dark_seer/dark_seer_wall_of_replica.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const replicateFx = dotaOnly('particles/units/heroes/hero_dark_seer/dark_seer_wall_of_replica_replicate.vpcf')
const SOUND = {
  start: dotaSound('Hero_Dark_Seer.Wall_of_Replica_Start', 'Damage.Send.Crit', 'ult'),
  loop: dotaSound('Hero_Dark_Seer.Wall_of_Replica_lp', ''),
}

interface Wall {
  readonly a: Vector
  readonly b: Vector
  readonly center: Vector
  /** along is the wall's direction (level, unit length); its normal is rotated 90°. */
  readonly along: Vector
  readonly until: number
  look?: Played
  quiet: () => void
  hum?: ReturnType<typeof marker>
  /** side is each hero's side of the wall last frame (+1 or -1), to see one step through it. */
  readonly side: Map<number, number>
  /** touched is when each hero last touched it (once a second). */
  readonly touched: Map<number, number>
  /** copied are the heroes it has made a replica of. */
  readonly copied: Set<number>
  /** replicas are the living copies, by body. */
  replicas: number[]
  ended: boolean
}

function wallOf(hero: HeroRuntime): { wall?: Wall } {
  return hero.state<{ wall?: Wall }>('wall_of_replica', () => ({}))
}

/** replicasOf lists the living replicas of his wall. */
export function replicasOf(hero: HeroRuntime): number[] {
  const w = wallOf(hero).wall
  if (!w) return []
  w.replicas = w.replicas.filter((e) => unitOf(e) !== undefined)
  return w.replicas
}

function fall(w: Wall): void {
  if (w.ended) return
  w.ended = true
  w.look?.remove()
  w.quiet()
  w.hum?.remove()
  for (const e of w.replicas) {
    const u = unitOf(e)
    if (u) removeUnit(u)
  }
  w.replicas = []
}

export const wallOfReplica: SimpleSpell = {
  id: 'wall_of_replica',
  name: 'Wall of Replica',
  short: `A ${width}u wall across your aim for ${seconds}s: enemy heroes touching it are slowed, take ${damage}, and a replica of each fights for you.`,
  cooldown: 60,
  color: '#ffb02e',
  icon: dotaIcon('dark_seer_wall_of_replica'),
  anim: 'wall_anim',
  animSeconds: 0.6,
  cast(ctx) {
    const { player, team, pawn } = ctx
    const center = groundPoint(ctx, range)
    const along = rotateFlat(flat(ctx.aim(300).dir), 90)
    const half = width / 2
    const ends = [add(center, scale(along, -half)), add(center, scale(along, half))].map((p) => floorAt(p, 200, 600) ?? p)
    const state = wallOf(ctx.hero)
    if (state.wall) fall(state.wall)
    sound(pawn.entity, SOUND.start)
    after(castPoint, () => {
      const w: Wall = {
        a: ends[0],
        b: ends[1],
        center,
        along,
        until: ctx.now + castPoint + seconds,
        quiet: () => {},
        side: new Map(),
        touched: new Map(),
        copied: new Set(),
        replicas: [],
        ended: false,
      }
      state.wall = w
      w.look = play(wallFx, ends[0], { points: { 1: ends[1] } })
      w.hum = marker(center)
      w.quiet = repeatSound(w.hum, SOUND.loop, loopSeconds)
      addTicker((now) => {
        if (w.ended) return false
        if (now >= w.until) {
          fall(w)
          return false
        }
        for (const { pawn: foe } of pawns()) {
          if (foe.team === team || foe.health <= 0) continue
          const rel = sub(foe.position, w.center)
          const t = rel.x * w.along.x + rel.y * w.along.y
          if (Math.abs(t) > half + touch || Math.abs(foe.position.z - w.center.z) > 300) {
            w.side.delete(foe.entity)
            continue
          }
          // Signed distance from the wall's line: its normal is along turned 90°.
          const d = rel.x * -w.along.y + rel.y * w.along.x
          const side = d >= 0 ? 1 : -1
          const was = w.side.get(foe.entity)
          w.side.set(foe.entity, side)
          if (Math.abs(d) > touch && (was === undefined || was === side)) continue
          if (now - (w.touched.get(foe.entity) ?? -10) < 1) continue
          w.touched.set(foe.entity, now)
          slow(foe.entity, slowSeconds, slowFactor)
          hurt(player, foe.entity, damage, 'Wall of Replica')
          if (w.copied.has(foe.entity)) continue
          w.copied.add(foe.entity)
          const kind = replicaOf(foe.entity)
          if (!kind) continue
          const on = add(w.center, scale(w.along, t))
          const at = floorAt({ ...on, z: foe.position.z }, 120, 400) ?? foe.position
          playIf(replicateFx, at, { parent: foe.entity, follow: { 1: lookOnPawn(foe.entity)?.modelEntity ?? foe.entity }, seconds: 2 })
          soundAtPoint(at, SOUND.start, 2)
          // The copy turns on its maker's foes: it faces back the way the hero came.
          const u = spawnUnit(kind, team, at, { owner: player, seconds: w.until - now, yaw: yawOf(scale({ x: -w.along.y, y: w.along.x, z: 0 }, -side)) })
          if (u) w.replicas.push(u.npc.entity)
        }
        return true
      })
    })
    return true
  },
  frame(ctx) {
    const w = wallOf(ctx.hero).wall
    if (!w || w.ended) return ctx.hero.note('wall_of_replica', undefined)
    const n = replicasOf(ctx.hero).length
    ctx.hero.note('wall_of_replica', `${Math.ceil(w.until - ctx.now)}s${n ? ` · ${n}` : ''}`)
  },
  dispose(hero) {
    const state = wallOf(hero)
    if (state.wall) fall(state.wall)
    state.wall = undefined
    hero.note('wall_of_replica', undefined)
  },
}
