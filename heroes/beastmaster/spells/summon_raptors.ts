// Summon Raptors: Beastmaster calls two hawks that circle above him for
// 25 s. Every 4 s each dives on the nearest enemy within 700 (heroes
// first): 190 damage and a 1 s root, then climbs back.
//
// Dota's top level: 2 hawks, 25 s, a dive every 4 s, 190 damage, 1 s root,
// 25 s cooldown. Dota's hawks are units that can be killed; here they are
// Dota's beastmaster_bird model flown by the mod above him (the mod's units
// walk), so they can't be hit. The look is Dota's beastmaster_call_bird as
// they come and beastmaster_shard_dive_impact where they strike, with
// Call.Hawk and Hawk.Target.
import type { Vector, WorldObject } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf } from '../../../core/dotafx'
import { declare, model, sound } from '../../../core/effects'
import { add, yawOf } from '../../../core/math'
import { dotaModels, dotaScale } from '../../../core/models.gen'
import { playLoop, playOnce } from '../../../core/puppet'
import { root } from '../../../core/status'
import { findTarget, inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell, SimpleSpellContext } from '../../simple'
import { axeAmp } from './wild_axes'

const seconds = 25
const every = 4
const reach = 700
const damage = 190
const rootSeconds = 1
const height = 220
const circle = 170
const dive = 0.35
const hawkModel = declare(dotaModels.beastmaster_bird.resource)
const call = dotaFx('particles/units/heroes/hero_beastmaster/beastmaster_call_bird.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const strike = dotaOnly('particles/units/heroes/hero_beastmaster/beastmaster_shard_dive_impact.vpcf')
const SOUND = {
  call: dotaSound('Hero_Beastmaster.Call.Hawk', 'Abrams.Melee.Swing'),
  dive: dotaSound('Hero_Beastmaster.Hawk.Target', 'Damage.Send.Crit'),
}

interface Hawk {
  readonly body: WorldObject
  readonly phase: number
  next: number
  /** diving: the target and when the dive began. */
  dive?: { entity: number; from: Vector; start: number; hit: boolean }
}

interface RaptorState {
  until: number
  hawks: Hawk[]
}

function raptorsOf(hero: HeroRuntime): RaptorState {
  return hero.state<RaptorState>('raptors', () => ({ until: 0, hawks: [] }))
}

function dismiss(hero: HeroRuntime): void {
  const r = raptorsOf(hero)
  for (const h of r.hawks) h.body.remove()
  r.hawks = []
  r.until = 0
  hero.note('summon_raptors', undefined)
}

/** perch is where a hawk circles: above the hero, turning. */
function perch(ctx: SimpleSpellContext, h: Hawk): Vector {
  const a = ctx.now * 1.6 + h.phase
  return add(ctx.pawn.position, { x: Math.cos(a) * circle, y: Math.sin(a) * circle, z: height })
}

export const summonRaptors: SimpleSpell = {
  id: 'summon_raptors',
  name: 'Summon Raptors',
  short: `Two hawks circle you for ${seconds}s; every ${every}s each dives on an enemy within ${reach}u: ${damage} and a ${rootSeconds}s root.`,
  cooldown: 25,
  color: '#d2b48c',
  icon: dotaIcon('beastmaster_summon_raptor'),
  anim: 'cast2_call_hawk',
  animSeconds: 0.4,
  cast(ctx) {
    dismiss(ctx.hero)
    const r = raptorsOf(ctx.hero)
    r.until = ctx.now + seconds
    for (const phase of [0, Math.PI]) {
      const body = model({ resource: hawkModel, position: ctx.pawn.position, scale: dotaScale })
      if (!body) continue
      const e = body.entity()
      if (e !== undefined) playLoop(e, 'bird_fly')
      r.hawks.push({ body, phase, next: ctx.now + 1 + phase / Math.PI * (every / 2) })
    }
    play(call, ctx.pawn.position, { seconds: 2 })
    sound(ctx.pawn.entity, SOUND.call)
    return r.hawks.length ? true : 'The hawks could not come'
  },
  frame(ctx) {
    const r = raptorsOf(ctx.hero)
    if (r.until === 0) return
    if (ctx.now >= r.until) return dismiss(ctx.hero)
    ctx.hero.note('summon_raptors', `${Math.ceil(r.until - ctx.now)}s`)
    for (const h of r.hawks) {
      const home = perch(ctx, h)
      if (h.dive) {
        const prey = findTarget(ctx.team, h.dive.entity)
        const s = (ctx.now - h.dive.start) / dive
        const goal = prey ? { ...prey.position, z: prey.position.z + 40 } : h.dive.from
        if (s < 1) {
          const p = { x: h.dive.from.x + (goal.x - h.dive.from.x) * s, y: h.dive.from.y + (goal.y - h.dive.from.y) * s, z: h.dive.from.z + (goal.z - h.dive.from.z) * s }
          h.body.move(p, { pitch: 30, yaw: yawOf({ x: goal.x - p.x, y: goal.y - p.y, z: 0 }), roll: 0 })
          continue
        }
        if (!h.dive.hit) {
          h.dive.hit = true
          if (prey) {
            playIf(strike, prey.position, { seconds: 1.5 })
            sound(prey.entity, SOUND.dive)
            hurt(ctx.player, prey.entity, damage * axeAmp(prey.entity), 'Summon Raptors')
            root(prey.entity, rootSeconds)
          }
        }
        if (s < 2) {
          const back = s - 1
          const p = { x: goal.x + (home.x - goal.x) * back, y: goal.y + (home.y - goal.y) * back, z: goal.z + (home.z - goal.z) * back }
          h.body.move(p, { pitch: -20, yaw: yawOf({ x: home.x - p.x, y: home.y - p.y, z: 0 }), roll: 0 })
          continue
        }
        h.dive = undefined
        const e = h.body.entity()
        if (e !== undefined) playLoop(e, 'bird_fly')
      }
      h.body.move(home, { pitch: 0, yaw: (((ctx.now * 1.6 + h.phase) * 180) / Math.PI + 90) % 360, roll: 0 })
      if (ctx.now < h.next) continue
      h.next = ctx.now + every
      const near = inRadius(ctx.team, ctx.pawn.position, reach)
      const prey = near.find((t) => t.kind === 'hero') ?? near[0]
      if (!prey) continue
      h.dive = { entity: prey.entity, from: home, start: ctx.now, hit: false }
      const e = h.body.entity()
      if (e !== undefined) playOnce(e, 'bird_cast_dive_bomb')
    }
  },
  died(hero) {
    dismiss(hero)
  },
  dispose(hero) {
    dismiss(hero)
  },
}
