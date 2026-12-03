// Blink: Anti-Mage vanishes and reappears at the crosshair, up to 1100 away.
//
// Dota's top level: 1100 range, 6 s cooldown. The look is Dota's
// antimage_blink_start where he leaves and antimage_blink_end where he lands
// (both draw his model at CP1's place), with Blink_out and Blink_in.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf } from '../../../core/dotafx'
import { sound, soundAtPoint } from '../../../core/effects'
import { dotaIcon } from '../../../hud/icons'
import { groundPoint } from '../../common'
import type { SimpleSpell } from '../../simple'

const range = 1100
const out = dotaFx('particles/units/heroes/hero_antimage/antimage_blink_start.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const into = dotaOnly('particles/units/heroes/hero_antimage/antimage_blink_end.vpcf')
const SOUND = {
  out: dotaSound('Hero_Antimage.Blink_out', 'Haze.Smoke.Bomb.Cast'),
  in: dotaSound('Hero_Antimage.Blink_in', ''),
}

export const blink: SimpleSpell = {
  id: 'blink',
  name: 'Blink',
  short: `Teleport to the crosshair, up to ${range}u.`,
  cooldown: 6,
  color: '#8ab4ff',
  icon: dotaIcon('antimage_blink'),
  anim: 'blink_anim',
  animSeconds: 0.3,
  cast(ctx) {
    const from = ctx.pawn.position
    const to = groundPoint(ctx, range)
    play(out, from, { points: { 1: from }, seconds: 1.5 })
    soundAtPoint(from, SOUND.out, 1)
    ctx.player.teleport(to, ctx.pawn.eyeAngles)
    playIf(into, to, { points: { 1: to }, seconds: 1.5 })
    sound(ctx.pawn.entity, SOUND.in)
    return true
  },
}
