// Hookshot: Clockwerk fires a grappling hook along his aim. If it catches a
// unit (an enemy, or an allied hero) he reels himself in at the hook's speed;
// where he lands every enemy within 175 of it takes 275 and is stunned 1.6 s,
// and enemies he bowls through on the way get the same. A miss (a wall, or
// 3000 with nothing caught) reels the hook back with him standing.
//
// Dota's top level: 3000 range, 6000 a second (hook and flight), 125 latch
// radius, 175 stun radius, 275 magical damage, 1.6 s stun, 0.3 s cast point,
// 30 s cooldown (24 here). It latches onto any unit, allies too (Dota
// includes allied creeps; here the allied heroes). He is held where he
// stands while the hook flies, as in Dota. A channel moves him (player.move
// each frame, as Rolling Boulder): another key breaks it, as a stun breaks
// Dota's. Walls stop the hook; a wall between him and the unit stops his
// flight short, with no landing hit. The look is Dota's: the rattletrap_hookshot
// chain from him to its head (CP1 the head: a marker this code moves, then the
// unit; CP2.x the speed; CP3.x its lifetime), killed at once when it is done,
// and his hookshot_start, hookshot_loop and hookshot_end sequences, with
// Hero_Rattletrap.Hookshot.Fire, .Impact, .Retract and .Damage.
import { Layers, trace, type Vector } from 'modlock'

import { floorAt } from '../../../core/aim'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { marker, sound } from '../../../core/effects'
import { add, distance, flat, flatDistance, normalize3, scale, sub } from '../../../core/math'
import { stun } from '../../../core/status'
import { findTarget, inRadius, nearSegment } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { alliedHeroes } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const range = 3000
const speed = 6000
const latch = 125
const stunRadius = 175
const damage = 275
const stunSeconds = 1.6
const castPoint = 0.3
/** reach is how close he flies to the unit he hooked before he lands. */
const reach = 90
const hookFx = dotaFx('particles/units/heroes/hero_rattletrap/rattletrap_hookshot.vpcf', 'particles/abilities/kelvin/ice_beam_dmg.vpcf')
const SOUND = {
  fire: dotaSound('Hero_Rattletrap.Hookshot.Fire', 'Bebop.Hook.Cast'),
  impact: dotaSound('Hero_Rattletrap.Hookshot.Impact', 'Bebop.Hook.NPC'),
  retract: dotaSound('Hero_Rattletrap.Hookshot.Retract', 'Bebop.Hook.Retract'),
  damage: dotaSound('Hero_Rattletrap.Hookshot.Damage', 'Damage.Send.Crit', 'ult'),
}

type Phase = 'wait' | 'out' | 'pull' | 'back'

/** blocked says whether the level stands between two points at waist height. */
function blocked(a: Vector, b: Vector): boolean {
  const hit = trace({ start: { ...a, z: a.z + 40 }, end: { ...b, z: b.z + 40 }, layers: Layers.staticLevel })
  return hit !== undefined && !hit.startSolid
}

export const hookshot: SimpleSpell = {
  id: 'hookshot',
  name: 'Hookshot',
  short: `Hook along your aim (${range}u): caught a unit, you fly to it; enemies within ${stunRadius}u take ${damage} and a ${stunSeconds}s stun.`,
  cooldown: 24,
  color: '#ffb02e',
  icon: dotaIcon('rattletrap_hookshot'),
  cast(ctx) {
    const a = ctx.aim(range)
    const { player, team } = ctx
    const me = ctx.pawn.entity
    const ignore = [me, ...(ctx.hero.look?.modelEntity !== undefined ? [ctx.hero.look.modelEntity] : [])]
    let stand = ctx.pawn.position
    let phase: Phase = 'wait'
    let last = 0
    let dir: Vector = a.dir
    let head: Vector = stand
    let out = 0
    let headMarker: ReturnType<typeof marker>
    let chain: Played | undefined
    /** hooked is the unit caught, where it was last seen, and whether it is an enemy. */
    let hooked: { entity: number; at: Vector; enemy: boolean } | undefined
    const hit = new Set<number>()

    const strike = (entity: number) => {
      if (hit.has(entity)) return
      hit.add(entity)
      sound(entity, SOUND.damage)
      hurt(player, entity, damage, 'Hookshot')
      stun(entity, stunSeconds)
    }
    const done = () => {
      chain?.remove(true)
      chain = undefined
      headMarker?.remove()
      headMarker = undefined
    }

    ctx.playAnim('hookshot_start_anim', 0.8)
    ctx.hero.channel({
      id: 'hookshot',
      seconds: castPoint + (range / speed) * 2 + 1.5,
      anim: 'hookshot_loop_anim',
      still: false,
      tick(c, elapsed) {
        const dt = elapsed - last
        last = elapsed
        const pawn = c.pawn
        if (phase === 'wait') {
          c.player.move(stand, pawn.eyeAngles)
          if (elapsed < castPoint) return
          // The hook leaves as the arm comes round, toward the crosshair's point.
          head = add(stand, add(scale(flat(a.dir), 30), { x: 0, y: 0, z: 62 }))
          const toward = sub(a.point, head)
          dir = Math.hypot(toward.x, toward.y, toward.z) > 150 ? normalize3({ ...toward, z: toward.z * 0.3 }) : a.dir
          headMarker = marker(head)
          const headEntity = headMarker?.entity()
          chain = play(hookFx, head, {
            parent: pawn.entity,
            points: {
              2: { x: speed * 1.3, y: 0, z: 0 },
              // CP3.x: how long the chain lives; allow the trip out, back and a slow flight.
              3: { x: (range / speed) * 2 + 2, y: 0, z: 0 },
            },
            ...(headEntity !== undefined ? { follow: { 1: headEntity } } : {}),
          })
          sound(pawn.entity, SOUND.fire)
          phase = 'out'
          return
        }
        if (phase === 'out') {
          c.player.move(stand, pawn.eyeAngles)
          const next = add(head, scale(dir, speed * dt))
          out += speed * dt
          const low = { x: 0, y: 0, z: -50 }
          const foe = nearSegment(team, add(head, low), add(next, low), latch)[0]
          const friend = foe ? undefined : alliedHeroes(team, next, latch).find((h) => h.entity !== me && Math.abs(h.position.z - next.z) < 200)
          const caught = foe ?? friend
          const wall = trace({ start: head, end: next, layers: Layers.solid, ignore })
          if (caught) {
            hooked = { entity: caught.entity, at: caught.position, enemy: foe !== undefined }
            head = { ...caught.position, z: caught.position.z + 50 }
            sound(caught.entity, SOUND.impact)
            headMarker?.move(head)
            phase = 'pull'
            return
          }
          if ((wall && !wall.startSolid && !findTarget(team, wall.entity)) || out >= range) {
            head = wall && !wall.startSolid ? wall.position : next
            headMarker?.move(head)
            sound(pawn.entity, SOUND.retract)
            phase = 'back'
            return
          }
          head = next
          headMarker?.move(head)
          return
        }
        if (phase === 'back') {
          c.player.move(stand, pawn.eyeAngles)
          const home = add(pawn.position, { x: 0, y: 0, z: 62 })
          const left = distance(home, head)
          if (left < 90) {
            done()
            c.hero.stopChannel(true)
            return
          }
          head = add(head, scale(normalize3(sub(home, head)), Math.min(left, speed * dt)))
          headMarker?.move(head)
          return
        }
        // Pull: he flies to the unit, bowling enemies over on the way.
        if (!hooked) return
        const alive = hooked.enemy ? findTarget(team, hooked.entity) : alliedHeroes(team, hooked.at, 1500).find((h) => h.entity === hooked!.entity)
        if (alive) hooked.at = alive.position
        head = { ...hooked.at, z: hooked.at.z + 50 }
        headMarker?.move(head)
        const gap = flatDistance(stand, hooked.at)
        const step = speed * dt
        if (gap - reach <= step) {
          const land = add(hooked.at, scale(flat(sub(stand, hooked.at)), Math.min(reach, gap)))
          const ground = floorAt(land, 120, 400) ?? land
          if (!blocked(stand, ground)) stand = ground
          c.player.move(stand, pawn.eyeAngles, { x: 0, y: 0, z: 0 })
          for (const t of inRadius(team, hooked.at, stunRadius)) strike(t.entity)
          c.playAnim('hookshot_end', 0.33)
          done()
          c.hero.stopChannel(true)
          return
        }
        const toward = sub(hooked.at, stand)
        const along = step / Math.max(1, Math.hypot(toward.x, toward.y))
        const next = add(stand, scale(toward, along))
        if (blocked(stand, next)) {
          c.player.move(stand, pawn.eyeAngles, { x: 0, y: 0, z: 0 })
          done()
          c.hero.stopChannel(true)
          return
        }
        for (const t of nearSegment(team, stand, next, stunRadius)) strike(t.entity)
        const v = scale(normalize3(toward), speed)
        stand = next
        c.player.move(stand, pawn.eyeAngles, v)
      },
      end() {
        done()
      },
    })
    return true
  },
}
