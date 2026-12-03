// Meat Hook: Pudge flings his hook along the aim. The first enemy it catches
// takes a heavy hit and is dragged back to Pudge (mobs are hauled all the way;
// heroes are held by the stun). Walls stop the hook. Dota's numbers: 360 pure
// damage, 1300 range, 1600 speed, 100 wide, 0.3 s cast point, 12 s cooldown.
//
// The chain (pudge_meathook) is driven as Dota's own code drives it: CP1 is
// the hook's head (a marker this code moves), CP2 = (speed, range, width),
// CP3.x its lifetime, CP4.x = 1 while it flies out and CP5.x = 1 once it
// comes back (the chain's retract operators), and it is destroyed at once
// when it is home. A soft stop let the flying hook particle keep going with
// its control points gone, and it shot up into the air.
//
// Sounds as in Dota: AttackHookExtend while it flies out, cut when it turns
// round; AttackHookRetract (the same chain rattle) on the way back, cut when
// it is home, then AttackHookRetractStop.
import { Layers, trace, type Vector } from 'modlock'

import { dotaSound, loopSound } from '../../../core/dotasound'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { addTicker, marker, sound } from '../../../core/effects'
import { add, distance, normalize3, scale, sub } from '../../../core/math'
import { push, stun } from '../../../core/status'
import { findTarget, nearSegment } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import { chest, handOf } from '../../common'
import type { SimpleSpell } from '../../simple'

const range = 1300
const speed = 1600
const width = 100
const damage = 360
const castPoint = 0.3
const hookFx = dotaFx('particles/units/heroes/hero_pudge/pudge_meathook.vpcf', 'particles/abilities/kelvin/ice_beam_dmg.vpcf')
const impact = dotaFx('particles/units/heroes/hero_pudge/pudge_meathook_impact.vpcf', 'particles/abilities/melee/melee_impact_heavy.vpcf')
const extendSound = dotaSound('Hero_Pudge.AttackHookExtend', 'Bebop.Hook.Cast')
const impactSound = dotaSound('Hero_Pudge.AttackHookImpact', 'Bebop.Hook.NPC')
const retractSound = dotaSound('Hero_Pudge.AttackHookRetract', 'Bebop.Hook.Retract')
const homeSound = dotaSound('Hero_Pudge.AttackHookRetractStop', '')
const off = { x: 0, y: 0, z: 0 }
const on = { x: 1, y: 0, z: 0 }

export const meatHook: SimpleSpell = {
  id: 'meat_hook',
  name: 'Meat Hook',
  short: `Hook flies ${range}u: the first enemy takes ${damage} and is dragged back.`,
  cooldown: 12,
  color: '#c75a4a',
  icon: dotaIcon('pudge_meat_hook'),
  anim: 'pudge_meathook_start_anim',
  animSeconds: 0.5,
  cast(ctx) {
    const a = ctx.aim(range)
    const { player, team } = ctx
    const ignore = [ctx.pawn.entity, ...(ctx.hero.look?.modelEntity !== undefined ? [ctx.hero.look.modelEntity] : [])]
    let wait = castPoint
    let dir: Vector = a.dir
    let pos: Vector = handOf(ctx)
    let out = 0
    let caught: number | undefined
    let returning = false
    let head: ReturnType<typeof marker>
    let chain: Played | undefined
    let stopSound = () => {}

    const finish = (pawnEntity: number | undefined) => {
      stopSound()
      chain?.remove(true)
      head?.remove()
      if (pawnEntity !== undefined) sound(pawnEntity, homeSound)
    }

    addTicker((_now, dt) => {
      const pawn = player.pawn()
      if (!pawn || pawn.health <= 0) {
        finish(undefined)
        return false
      }
      // The cast point: the hook leaves as the arm comes round.
      if (wait > 0) {
        wait -= dt
        if (wait > 0) return true
        pos = add(pawn.position, add(scale(normalize3({ ...a.dir, z: 0 }), 30), { x: 0, y: 0, z: 62 }))
        const toward = sub(a.point, pos)
        dir = Math.hypot(toward.x, toward.y, toward.z) > 150 ? normalize3({ ...toward, z: toward.z * 0.3 }) : a.dir
        head = marker(pos)
        const headEntity = head?.entity()
        chain = play(hookFx, pos, {
          parent: pawn.entity,
          points: {
            2: { x: speed * 1.3, y: range, z: width },
            // CP3.x: it stops after 0.9 x this, so allow the slowest trip home.
            3: { x: ((range / speed) * 2 + 2) / 0.9, y: 0, z: 0 },
            4: on,
            5: off,
          },
          ...(headEntity !== undefined ? { follow: { 1: headEntity } } : {}),
        })
        stopSound = loopSound(pawn.entity, extendSound)
        return true
      }
      const home = add(pawn.position, { x: 0, y: 0, z: 62 })
      if (!returning) {
        const next = add(pos, scale(dir, speed * dt))
        out += speed * dt
        const wall = trace({ start: pos, end: next, layers: Layers.solid, ignore })
        const hit = nearSegment(team, { ...pos, z: pos.z - 50 }, { ...next, z: next.z - 50 }, width)[0]
        if (hit) {
          caught = hit.entity
          hurt(player, hit.entity, damage, 'Meat Hook')
          play(impact, chest(hit), { seconds: 1.5 })
          sound(hit.entity, impactSound)
          pos = chest(hit)
          returning = true
        } else if ((wall && !wall.startSolid && !findTarget(team, wall.entity)) || out >= range) {
          pos = wall && !wall.startSolid ? wall.position : next
          returning = true
        } else {
          pos = next
        }
        if (returning) {
          stopSound()
          stopSound = loopSound(pawn.entity, retractSound)
          chain?.set(4, off)
          chain?.set(5, on)
        }
      } else {
        const back = sub(home, pos)
        const left = distance(home, pos)
        if (left < 90) {
          finish(pawn.entity)
          return false
        }
        pos = add(pos, scale(normalize3(back), Math.min(left, speed * dt)))
        if (caught !== undefined) {
          const t = findTarget(team, caught)
          if (t) {
            stun(t.entity, 0.3)
            // Haul a mob along with the hook (heroes stay held by the stun).
            if (t.kind === 'mob') push(t.entity, scale(normalize3({ ...back, z: 0 }), speed), 0.1)
          }
        }
      }
      head?.move(pos)
      return true
    })
    return true
  },
}
