// Earthbind: Meepo tosses a net at the spot under the crosshair. Every enemy
// within 220 of where it lands is rooted for 2 s. His clones throw their own
// at enemies near them (divided_we_stand.ts calls throwNet).
//
// Dota's top level: 1200 range, 220 radius, 2 s root, 1200 projectile speed,
// 10 s cooldown, no damage. The look is Dota's meepo_earthbind_projectile_fx
// flying to the spot (a self-steering projectile: CP1/CP4 a marker on the
// spot, CP2.x the speed) and meepo_earthbind, the net, on each one caught,
// with Earthbind.Cast and Earthbind.Target.
import { after, type Vector } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, Marks } from '../../../core/dotafx'
import { fx, marker, sound, soundAtPoint } from '../../../core/effects'
import { distance } from '../../../core/math'
import { now } from '../../../core/clock'
import { root } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { groundPoint, handOf } from '../../common'
import type { SimpleSpell } from '../../simple'

const range = 1200
const radius = 220
const seconds = 2
const speed = 1200
const flying = dotaFx('particles/units/heroes/hero_meepo/meepo_earthbind_projectile_fx.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const bound = new Marks(dotaOnly('particles/units/heroes/hero_meepo/meepo_earthbind.vpcf'), 0)
const SOUND = {
  cast: dotaSound('Hero_Meepo.Earthbind.Cast', 'Abrams.Melee.Swing'),
  target: dotaSound('Hero_Meepo.Earthbind.Target', 'Damage.Send.Crit'),
}

/**
 * throwNet flies a net from `from` to `to` and roots the enemies of team
 * around where it lands. Meepo and his clones both throw with it.
 */
export function throwNet(team: number, from: Vector, to: Vector, thrower?: number): void {
  if (thrower !== undefined) sound(thrower, SOUND.cast)
  const point = marker(to)
  const pe = point?.entity()
  const net = fx(flying, from, undefined, {
    point: { index: 2, position: { x: speed, y: 0, z: 0 } },
    anchors: pe !== undefined ? [1, 4].map((index) => ({ index, entity: pe })) : [],
  })
  after(distance(from, to) / speed, () => {
    net?.remove()
    point?.remove()
    let caught = false
    const until = now() + seconds
    for (const t of inRadius(team, to, radius)) {
      root(t.entity, seconds)
      bound.mark(t.entity, t.position, until)
      caught = true
    }
    soundAtPoint(to, caught ? SOUND.target : '', 3)
  })
}

export const earthbind: SimpleSpell = {
  id: 'earthbind',
  name: 'Earthbind',
  short: `Toss a net at the crosshair: enemies within ${radius}u are rooted for ${seconds}s.`,
  cooldown: 10,
  color: '#7fd3ff',
  icon: dotaIcon('meepo_earthbind'),
  anim: 'earthbind_anim',
  animSeconds: 0.5,
  cast(ctx) {
    throwNet(ctx.team, handOf(ctx), groundPoint(ctx, range), ctx.pawn.entity)
    return true
  },
  frame(ctx) {
    bound.sweep(ctx.now)
  },
  dispose() {
    bound.clear()
  },
}
