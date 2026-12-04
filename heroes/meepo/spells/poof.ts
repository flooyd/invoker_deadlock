// Poof: Meepo channels for 1.5 s, then vanishes and appears beside the Meepo
// nearest the crosshair (or where he stands, when that is himself). Every
// other Meepo poofs along with him. Each one deals 140 to the enemies within
// 400 of where it left and of where it lands, so four Meepos landing on one
// spot is Dota's poof burst.
//
// Dota's top level: 1.5 s channel, 400 radius, 140 damage at both ends (once
// when poofing onto himself), 6 s cooldown. Dota's alt-cast sends all the
// Meepos too; here they always come (they are AI units, not separately
// cast). The look is Dota's meepo_poof_start on each Meepo while it
// channels and meepo_poof_end where it lands, with Poof.Channel, Poof.End00
// and Poof.Damage.
import type { Vector } from 'modlock'

import { now } from '../../../core/clock'
import { dotaSound, loopSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { sound, soundAtPoint } from '../../../core/effects'
import { flat, flatDistance, forward, sub } from '../../../core/math'
import { root } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { type Unit, unitOf } from '../../../mobs/ai'
import { dotaIcon } from '../../../hud/icons'
import { groundPoint } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'
import { meepos, spotBeside } from './divided_we_stand'

const channel = 1.5
const radius = 400
const damage = 140
const start = dotaFx('particles/units/heroes/hero_meepo/meepo_poof_start.vpcf', 'particles/abilities/haze/haze_invis_smoke_bomb.vpcf')
const end = dotaOnly('particles/units/heroes/hero_meepo/meepo_poof_end.vpcf')
const SOUND = {
  channel: dotaSound('Hero_Meepo.Poof.Channel', 'Drifter.Stalkers.Mark.Teleport.StartCast'),
  land: dotaSound('Hero_Meepo.Poof.End00', 'Drifter.Stalkers.Mark.Teleport'),
  damage: dotaSound('Hero_Meepo.Poof.Damage', ''),
}

export const poof: SimpleSpell = {
  id: 'poof',
  name: 'Poof',
  short: `Channel ${channel}s, then all your Meepos poof to the one nearest the crosshair: ${damage} dmg in ${radius}u where each leaves and lands.`,
  cooldown: 6,
  color: '#c78bff',
  icon: dotaIcon('meepo_poof'),
  cast(ctx) {
    const aimAt = groundPoint(ctx, 30000)
    const clones = meepos(ctx.hero)
    // The Meepo nearest the crosshair: a clone, or Meepo himself.
    let dest: Unit | undefined
    let best = flatDistance(ctx.pawn.position, aimAt)
    for (const u of clones) {
      const d = flatDistance(u.position, aimAt)
      if (d < best) {
        best = d
        dest = u
      }
    }
    const destEntity = dest?.npc.entity
    const goers = clones.filter((u) => u !== dest).map((u) => u.npc.entity)
    const glows: Played[] = [play(start, ctx.pawn.position, { parent: ctx.pawn.entity })]
    for (const e of goers) {
      const u = unitOf(e)
      if (!u) continue
      glows.push(play(start, u.position, { parent: u.npc.entity }))
      root(e, channel)
      u.puppet?.loop('poof_anim', channel, ctx.now)
    }
    const quiet = loopSound(ctx.pawn.entity, SOUND.channel)
    const team = ctx.team
    const player = ctx.player
    ctx.hero.channel({
      id: 'poof',
      seconds: channel,
      anim: 'poof_anim',
      end(c, completed) {
        for (const g of glows) g.remove()
        quiet()
        if (!completed) {
          for (const e of goers) unitOf(e)?.puppet?.rest()
          ctx.hero.say('Poof interrupted', 1.5)
          return
        }
        const pawn = player.pawn()
        if (!pawn || pawn.health <= 0) return
        const target = destEntity !== undefined ? unitOf(destEntity) : undefined
        const onSelf = !target || target.diedAt !== 0
        const there = onSelf ? pawn.position : target.position
        const away = flat(sub(there, pawn.position))
        const facing = Math.hypot(away.x, away.y) > 1 ? away : flat(forward(pawn.eyeAngles))
        const t = now()
        const blast = (at: Vector) => {
          playIf(end, at, { seconds: 2 })
          let hit = false
          for (const v of inRadius(team, at, radius)) {
            hurt(player, v.entity, damage, 'Poof')
            hit = true
          }
          if (hit) soundAtPoint(at, SOUND.damage, 2)
        }
        // Meepo himself: once in place when poofing onto himself, else at both ends.
        blast(pawn.position)
        if (!onSelf) {
          const spot = spotBeside(there, facing, 0, 90)
          player.teleport(spot, pawn.eyeAngles)
          blast(spot)
        }
        sound(pawn.entity, SOUND.land)
        c?.playAnim('poof_end_anim', 0.5)
        // The others leave where they stand and land around him.
        goers.forEach((e, i) => {
          const u = unitOf(e)
          if (!u || u.diedAt !== 0) return
          blast(u.position)
          const spot = spotBeside(there, facing, i + 1, 150)
          u.position = spot
          u.npc.move(spot, { pitch: 0, yaw: u.yaw, roll: 0 })
          u.puppet?.play('poof_end_anim', 0.5, t)
          blast(spot)
        })
      },
    })
    return true
  },
}
