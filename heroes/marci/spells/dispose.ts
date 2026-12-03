// Dispose: Marci grabs the enemy in front of her and hurls it over her head
// to land 300 behind her. It lands for 330 and a 50% slow for 3 s, and so
// does every enemy within 250 of where it lands.
//
// Dota's top level: 175 grab range (250 here), thrown 250 behind her, 330
// damage, 50% slow for 3 s, 10 s cooldown. A mob flies (`push` along the
// arc, `lift`); a hero can't be thrown by the mod, so it is stunned for the
// flight and the landing hits around it. The look is Dota's: marci_grapple
// between her and the target (CP1 her, CP2 it), marci_dispose_land_aoe where
// it lands, marci_dispose_debuff on the slowed, with Grapple.Cast and
// Grapple.Impact.
import { after, type Vector } from 'modlock'

import { floorAt } from '../../../core/aim'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, Marks, play, playIf } from '../../../core/dotafx'
import { sound, soundAtPoint } from '../../../core/effects'
import { add, flat, scale, sub } from '../../../core/math'
import { lift, push, slow, stun } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { pickTarget } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const range = 250
const behind = 300
const flight = 0.55
const damage = 330
const radius = 250
const slowFactor = 0.5
const slowSeconds = 3
const grab = dotaFx('particles/units/heroes/hero_marci/marci_grapple.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const land = dotaOnly('particles/units/heroes/hero_marci/marci_dispose_land_aoe.vpcf')
const dazed = new Marks(dotaOnly('particles/units/heroes/hero_marci/marci_dispose_debuff.vpcf'), 0)
const SOUND = {
  cast: dotaSound('Hero_Marci.Grapple.Cast', 'Abrams.Melee.Swing'),
  impact: dotaSound('Hero_Marci.Grapple.Impact', 'Damage.Send.Crit'),
}

export const dispose: SimpleSpell = {
  id: 'dispose',
  name: 'Dispose',
  short: `Throw the enemy in front of you ${behind}u behind you: ${damage} damage and a ${slowFactor * 100}% slow for ${slowSeconds}s where it lands, to all within ${radius}u.`,
  cooldown: 10,
  color: '#e07030',
  icon: dotaIcon('marci_grapple'),
  anim: 'marci_cast_grapple_alt_stationary',
  animSeconds: 0.6,
  cast(ctx) {
    const target = pickTarget(ctx, range, 25)
    if (!target) return 'No one in reach to throw'
    const me = ctx.pawn.position
    const away = sub(me, target.position)
    const dir = Math.hypot(away.x, away.y) > 1 ? flat(away) : flat(scale(ctx.aim(100).dir, -1))
    const guess: Vector = add(me, scale(dir, behind))
    const spot = floorAt(guess, 200, 400) ?? guess
    play(grab, target.position, { follow: { 1: ctx.pawn.entity, 2: target.entity }, seconds: flight + 0.3 })
    sound(ctx.pawn.entity, SOUND.cast)
    if (target.kind === 'mob') {
      const travel = sub(spot, target.position)
      push(target.entity, scale({ x: travel.x, y: travel.y, z: 0 }, 1 / flight), flight)
      lift(target.entity, flight)
    } else {
      stun(target.entity, flight)
    }
    const { player, team } = ctx
    after(flight, () => {
      playIf(land, spot, { seconds: 2 })
      soundAtPoint(spot, SOUND.impact, 2)
      const hit = new Set<number>()
      for (const t of [...inRadius(team, spot, radius), target]) {
        if (hit.has(t.entity)) continue
        hit.add(t.entity)
        hurt(player, t.entity, damage, 'Dispose')
        slow(t.entity, slowSeconds, slowFactor)
        dazed.mark(t.entity, t.position, ctx.now + flight + slowSeconds)
      }
    })
    return true
  },
}
