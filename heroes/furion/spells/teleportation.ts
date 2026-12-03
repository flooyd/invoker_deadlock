// Teleportation: channel for a few seconds where you stand, then appear at the
// spot under the crosshair, anywhere you can see. The destination glows for
// everyone while you channel. Casting anything else, or dying, breaks it.
// Dota's top level: 3 s, 20 s cooldown. The portal's hum stops with the
// channel, and he leaves with Teleport_Disappear.
import { dotaSound, loopSound } from '../../../core/dotasound'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { sound, soundAtPoint } from '../../../core/effects'
import { dotaIcon } from '../../../hud/icons'
import { groundPoint } from '../../common'
import type { SimpleSpell } from '../../simple'

const channel = 3
const range = 12000
const start = dotaFx('particles/units/heroes/hero_furion/furion_teleport.vpcf', 'particles/abilities/haze/haze_invis_smoke_bomb.vpcf')
const end = dotaFx('particles/units/heroes/hero_furion/furion_teleport_end.vpcf', 'particles/abilities/pocket/pocket_satchel_ring_telegraph.vpcf')

export const teleportation: SimpleSpell = {
  id: 'teleportation',
  name: 'Teleportation',
  short: `Channel ${channel}s, then teleport to the crosshair.`,
  cooldown: 20,
  color: '#9be07a',
  icon: dotaIcon('furion_teleportation'),
  cast(ctx) {
    const dest = groundPoint(ctx, range)
    const here: Played = play(start, ctx.pawn.position, { parent: ctx.pawn.entity })
    const there: Played = play(end, dest, { points: { 1: dest } })
    const quiet = loopSound(ctx.pawn.entity, dotaSound('Hero_Furion.Teleport_Grow', 'Drifter.Stalkers.Mark.Teleport.StartCast'))
    ctx.hero.channel({
      id: 'teleportation',
      seconds: channel,
      anim: 'cast_teleportation',
      end(c, completed) {
        here.remove()
        there.remove()
        quiet()
        if (!completed) {
          ctx.hero.say('Teleportation interrupted', 1.5)
          return
        }
        const pawn = ctx.player.pawn()
        if (!pawn) return
        soundAtPoint(pawn.position, dotaSound('Hero_Furion.Teleport_Disappear', ''))
        ctx.player.teleport(dest, pawn.eyeAngles)
        play(end, dest, { points: { 1: dest }, seconds: 2 })
        sound(pawn.entity, dotaSound('Hero_Furion.Teleport_Appear', 'Drifter.Stalkers.Mark.Teleport'))
        c?.playAnim('teleport_end', 0.6)
      },
    })
    return true
  },
}
