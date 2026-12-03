// Reality Rift: Chaos Knight tears reality between himself and the enemy
// under the crosshair. It is dragged up to 450 toward him, he and his
// phantasms appear beside it, and for 6 s its armor is torn: his blows on it
// land 30% harder.
//
// Dota's top level: 750 range, 450 pull, -7 armor for 6 s, 6 s cooldown.
// The mod has no armor; -7 is about 30% more physical damage in Dota, so it
// is +30% to his own attacks. The look is Dota's chaos_knight_reality_rift
// between them (CP1 his place, CP2 the target's) and
// chaos_knight_reality_rift_buff on the torn, with RealityRift and
// RealityRift.Target.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, Marks, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { add, flat, flatDistance, scale, sub, yawOf } from '../../../core/math'
import { now } from '../../../core/clock'
import { dotaIcon } from '../../../hud/icons'
import { pickTarget, placeAt } from '../../common'
import type { SimpleSpell } from '../../simple'
import { phantasms } from './phantasm'

const range = 750
const pull = 450
const seconds = 6
const amp = 1.3
const rift = dotaFx('particles/units/heroes/hero_chaos_knight/chaos_knight_reality_rift.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const torn = new Marks(dotaOnly('particles/units/heroes/hero_chaos_knight/chaos_knight_reality_rift_buff.vpcf'), 0)
const SOUND = {
  cast: dotaSound('Hero_ChaosKnight.RealityRift', 'Abrams.Melee.Swing'),
  target: dotaSound('Hero_ChaosKnight.RealityRift.Target', 'Damage.Send.Crit'),
}
const tornUntil = new Map<number, number>()

export const realityRift: SimpleSpell = {
  id: 'reality_rift',
  name: 'Reality Rift',
  short: `Drag an enemy up to ${pull}u to you and appear beside it; your blows on it land ${Math.round((amp - 1) * 100)}% harder for ${seconds}s.`,
  cooldown: 6,
  color: '#9932cc',
  icon: dotaIcon('chaos_knight_reality_rift'),
  anim: 'realityrift_anim',
  animSeconds: 0.4,
  cast(ctx) {
    const target = pickTarget(ctx, range, 15)
    if (!target) return 'No enemy in range'
    const from = ctx.pawn.position
    play(rift, from, { points: { 1: from, 2: target.position }, seconds: 1.5 })
    sound(ctx.pawn.entity, SOUND.cast)
    // The meeting point: the target dragged toward him, stopping short of him.
    const gap = flatDistance(from, target.position)
    const home = flat(sub(from, target.position))
    const meet = add(target.position, scale(home, Math.min(pull, Math.max(0, gap - 150))))
    placeAt(target.entity, meet)
    const mine = add(meet, scale(home, 110))
    ctx.player.teleport(mine, { pitch: ctx.pawn.eyeAngles.pitch, yaw: yawOf(sub(meet, mine)), roll: 0 })
    phantasms(ctx.hero).forEach((e, i) => placeAt(e, add(meet, scale(home, 110 + 60 * (i + 1)))))
    sound(target.entity, SOUND.target)
    tornUntil.set(target.entity, ctx.now + seconds)
    torn.mark(target.entity, meet, ctx.now + seconds)
    return true
  },
  modifyAttack(amount, target) {
    return now() < (tornUntil.get(target.entity) ?? 0) ? amount * amp : amount
  },
  frame(ctx) {
    torn.sweep(ctx.now)
    for (const [e, until] of tornUntil) if (ctx.now >= until) tornUntil.delete(e)
  },
  dispose() {
    torn.clear()
    tornUntil.clear()
  },
}
