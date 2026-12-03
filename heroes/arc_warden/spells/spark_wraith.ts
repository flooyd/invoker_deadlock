// Spark Wraith: Arc Warden calls a wraith at the crosshair (anywhere within
// 2000). After 1.5 s it wakes and waits up to 16 s; the first enemy within
// 375 it streaks into for 310 damage and a 1 s halt.
//
// Dota's top level: 2000 range, 1.5 s to wake, 16 s, 375 search radius, 550
// speed, 310 damage, a 100% slow for 1 s (a short root here), 4 s cooldown.
// The look is Dota's arc_warden_wraith at the spot (CP1.x the radius) and
// arc_warden_wraith_prj chasing its prey (core/homing), with
// SparkWraith.Cast, .Appear, .Activate and .Damage. The Tempest Double casts
// it too (`callWraith`).
import type { Player, Vector } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play } from '../../../core/dotafx'
import { addTicker, sound, soundAtPoint } from '../../../core/effects'
import { homing } from '../../../core/homing'
import { root, slow } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { groundPoint } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const range = 2000
const wake = 1.5
const lasts = 16
const search = 375
const speed = 550
const damage = 310
const halt = 1
const wraith = dotaFx('particles/units/heroes/hero_arc_warden/arc_warden_wraith.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const streak = dotaOnly('particles/units/heroes/hero_arc_warden/arc_warden_wraith_prj.vpcf')
const SOUND = {
  cast: dotaSound('Hero_ArcWarden.SparkWraith.Cast', 'Abrams.Melee.Swing'),
  appear: dotaSound('Hero_ArcWarden.SparkWraith.Appear', ''),
  activate: dotaSound('Hero_ArcWarden.SparkWraith.Activate', ''),
  damage: dotaSound('Hero_ArcWarden.SparkWraith.Damage', 'Damage.Send.Crit'),
}

/** callWraith raises one Spark Wraith at `at` for `player`'s team (Arc Warden and his Tempest Double). */
export function callWraith(player: Player, team: number, at: Vector, now: number): void {
  const shown = play(wraith, at, { points: { 1: { x: search, y: search, z: search }, 3: at }, seconds: lasts + wake })
  soundAtPoint(at, SOUND.appear, 2)
  const awake = now + wake
  const until = awake + lasts
  addTicker((t) => {
    if (t >= until) {
      shown.remove()
      return false
    }
    if (t < awake) return true
    const prey = inRadius(team, at, search).sort((a, b) => Math.hypot(a.position.x - at.x, a.position.y - at.y) - Math.hypot(b.position.x - at.x, b.position.y - at.y))[0]
    if (!prey) return true
    shown.remove()
    soundAtPoint(at, SOUND.activate, 2)
    homing({
      fx: streak,
      from: { ...at, z: at.z + 60 },
      target: prey.entity,
      team,
      speed,
      arrive(_hit, alive) {
        if (!alive) return
        sound(prey.entity, SOUND.damage)
        hurt(player, prey.entity, damage, 'Spark Wraith')
        root(prey.entity, halt)
        slow(prey.entity, halt, 0.1)
      },
    })
    return false
  })
}

export const sparkWraith: SimpleSpell = {
  id: 'spark_wraith',
  name: 'Spark Wraith',
  short: `A wraith at the crosshair wakes after ${wake}s and waits ${lasts}s; it streaks into the first enemy within ${search}u for ${damage} and a ${halt}s halt.`,
  cooldown: 4,
  color: '#9ad0ff',
  icon: dotaIcon('arc_warden_spark_wraith'),
  anim: 'aw_cast3_spark_wraith',
  animSeconds: 0.4,
  cast(ctx) {
    const at = groundPoint(ctx, range)
    sound(ctx.pawn.entity, SOUND.cast)
    callWraith(ctx.player, ctx.team, at, ctx.now)
    return true
  },
}
