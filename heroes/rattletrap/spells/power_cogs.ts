// Power Cogs: Clockwerk throws up a ring of eight energized cogs around
// himself for 8 s. Enemies caught inside can't get out; an enemy outside that
// touches a charged cog is shocked (292 damage) and flung 300 away, and that
// cog powers down. Clockwerk and his allies pass through freely.
//
// Dota's top level: 8 s, 215 ring radius, 220 magical damage plus 50% of the
// 145 mana burned (the mod has no mana, so the shock deals 220 + 72), a
// 300 knockback over 0.7 s, 0.2 s cast point, 15 s cooldown (12 here). Dota's
// cogs are units the enemy can break with 2 attacks, and Clockwerk can push
// them away; here they are models the mod holds the ring with (nothing aims
// at them), so neither. The ring is kept in code, not by collision: a mob or
// hero inside is put back at the ring's edge each frame, one outside that
// reaches a spent cog is held outside. The game's own troopers and neutrals
// (kind 'npc') can't be moved by the mod and walk through. Knockback: a mob
// slides (push); a hero is launched (a teleport with a velocity, as Roshan's
// throw) and held by a 0.7 s stun. The look is Dota's: the rattletrap_cog
// model (cog_spawn, cog_idle, cog_retract), rattletrap_cog_deploy bursting
// out from him (CP1 the centre), rattletrap_cog_ambient crackling on each
// charged cog, rattletrap_cog_attack arcing from the cog into the unit it
// shocks (CP1 the unit), with Hero_Rattletrap.Power_Cogs and
// Hero_Rattletrap.Power_Cogs_Impact.
import { after, pawns, type Vector } from 'modlock'

import { floorAt } from '../../../core/aim'
import { dotaSound } from '../../../core/dotasound'
import { dotaOnly, playIf, type Played } from '../../../core/dotafx'
import { addTicker, sound } from '../../../core/effects'
import { add, facingYaw, flat, flatDistance, rotateFlat, scale, sub, yawOf } from '../../../core/math'
import { dotaPuppet, Puppet } from '../../../core/puppet'
import { push, stun } from '../../../core/status'
import { enemiesOf } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { placeAt } from '../../common'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const count = 8
const radius = 215
const seconds = 8
const damage = 220
const manaBurn = 145
/** burnShare is the part of the mana burned that Dota adds to the damage. */
const burnShare = 0.5
const shock = Math.round(damage + manaBurn * burnShare)
const knock = 300
const knockSeconds = 0.7
const castPoint = 0.2
/** wall is how thick the ring is: a unit is held this far inside or outside the cogs' line. */
const wall = 45
/** touch is how close to a cog an outsider must come to be shocked. */
const touch = 130
const cogLook = dotaPuppet('rattletrap_cog')
const deployFx = dotaOnly('particles/units/heroes/hero_rattletrap/rattletrap_cog_deploy.vpcf')
const ambientFx = dotaOnly('particles/units/heroes/hero_rattletrap/rattletrap_cog_ambient.vpcf')
const shockFx = dotaOnly('particles/units/heroes/hero_rattletrap/rattletrap_cog_attack.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Rattletrap.Power_Cogs', 'Abrams.Melee.Swing'),
  shock: dotaSound('Hero_Rattletrap.Power_Cogs_Impact', 'Damage.Receive.Poison'),
}

interface Cog {
  readonly at: Vector
  readonly puppet: Puppet | undefined
  charged: boolean
  spark: Played | undefined
}

interface Ring {
  readonly center: Vector
  readonly cogs: Cog[]
  /** inside are the enemies the ring closed on. */
  readonly inside: Set<number>
  /** flung are the units a cog just threw, until when: the ring lets them fly. */
  readonly flung: Map<number, number>
  until: number
}

function ringsOf(hero: HeroRuntime): Ring[] {
  return hero.state<Ring[]>('power_cogs', () => [])
}

function powerDown(cog: Cog): void {
  cog.charged = false
  cog.spark?.remove()
  cog.spark = undefined
}

function fold(ring: Ring, now: number, at = 0.6): void {
  ring.until = 0
  for (const cog of ring.cogs) {
    powerDown(cog)
    cog.puppet?.play('cog_retract', at, now)
    after(at, () => cog.puppet?.remove())
  }
}

function clear(hero: HeroRuntime): void {
  const rings = ringsOf(hero)
  for (const ring of rings) fold(ring, 0, 0)
  rings.length = 0
}

/** fling knocks a unit away from the ring: a mob slides, a hero is launched and held. */
function fling(entity: number, kind: 'mob' | 'hero' | 'npc', dir: Vector): void {
  stun(entity, knockSeconds)
  if (kind === 'mob') {
    push(entity, scale(dir, knock / knockSeconds), knockSeconds)
    return
  }
  const hero = pawns().find(({ pawn }) => pawn.entity === entity)
  if (!hero) return
  const p = hero.pawn.position
  hero.player.teleport({ ...p, z: p.z + 6 }, hero.pawn.eyeAngles, { x: dir.x * (knock / knockSeconds), y: dir.y * (knock / knockSeconds), z: 250 })
}

export const powerCogs: SimpleSpell = {
  id: 'power_cogs',
  name: 'Power Cogs',
  short: `A ring of cogs around you for ${seconds}s: enemies inside can't leave; one outside touching a cog takes ${shock} and is flung back.`,
  cooldown: 12,
  color: '#7fd3ff',
  icon: dotaIcon('rattletrap_power_cogs'),
  anim: 'power_cogs',
  animSeconds: 0.73,
  cast(ctx) {
    const { player, team, hero } = ctx
    after(castPoint, () => {
      const me = player.pawn()
      if (!me || me.health <= 0) return
      const center = me.position
      const start = ctx.now + castPoint
      const cogs: Cog[] = []
      for (let i = 0; i < count; i++) {
        const dir = rotateFlat({ x: 1, y: 0, z: 0 }, (360 * i) / count)
        const guess = add(center, scale(dir, radius))
        const at = floorAt(guess, 120, 300) ?? guess
        const puppet = Puppet.stand(cogLook, at, facingYaw(yawOf(dir)))
        puppet?.play('cog_spawn', 0.5, start)
        const spark = puppet?.entity !== undefined ? playIf(ambientFx, at, { parent: puppet.entity }) : undefined
        cogs.push({ at, puppet, charged: true, spark })
      }
      playIf(deployFx, center, { points: { 1: center }, seconds: 2 })
      sound(me.entity, SOUND.cast)
      const inside = new Set(
        enemiesOf(team)
          .filter((t) => flatDistance(t.position, center) <= radius && Math.abs(t.position.z - center.z) < 300)
          .map((t) => t.entity),
      )
      const ring: Ring = { center, cogs, inside, flung: new Map(), until: start + seconds }
      ringsOf(hero).push(ring)
      addTicker((now) => {
        if (ring.until === 0) return false
        if (now >= ring.until) {
          fold(ring, now)
          const rings = ringsOf(hero)
          rings.splice(rings.indexOf(ring), 1)
          return false
        }
        for (const t of enemiesOf(team, false)) {
          if (Math.abs(t.position.z - center.z) > 300) continue
          const d = flatDistance(t.position, center)
          const out = flat(sub(t.position, center))
          if (ring.inside.has(t.entity)) {
            // Trapped: back to the inner edge.
            if (d > radius - wall) placeAt(t.entity, { ...add(center, scale(out, radius - wall)), z: t.position.z })
            continue
          }
          if (d >= radius + wall || now < (ring.flung.get(t.entity) ?? 0)) continue
          const cog = cogs.find((c) => c.charged && flatDistance(c.at, t.position) <= touch)
          if (cog) {
            powerDown(cog)
            if (cog.puppet?.entity !== undefined) playIf(shockFx, cog.at, { parent: cog.puppet.entity, follow: { 1: t.entity }, seconds: 1.5 })
            sound(t.entity, SOUND.shock)
            hurt(player, t.entity, shock, 'Power Cogs')
            fling(t.entity, t.kind, out)
            ring.flung.set(t.entity, now + knockSeconds)
            continue
          }
          // A spent cog still stands in the way.
          placeAt(t.entity, { ...add(center, scale(out, radius + wall)), z: t.position.z })
        }
        return true
      })
    })
    return true
  },
  frame(ctx) {
    const rings = ringsOf(ctx.hero)
    const ring = rings[rings.length - 1]
    ctx.hero.note('power_cogs', ring && ring.until > ctx.now ? `${Math.ceil(ring.until - ctx.now)}s` : undefined)
  },
  died(hero) {
    hero.note('power_cogs', undefined)
  },
  dispose(hero) {
    clear(hero)
  },
}
