// Paralyzing Cask: Witch Doctor throws a cask at the enemy in front of him.
// It stuns and hurts each enemy it hits, then bounces to the nearest other
// enemy within 575 (heroes, the mod's mobs, lane troopers and neutrals),
// hitting harder each time: the first hit and six bounces. It may bounce
// back to a unit it hit before, as in Dota; it ends early only when nobody
// else is in reach.
//
// Dota's top level: 600 range (700 here), 6 bounces, 100 damage +20 a
// bounce, 0.8 s stun on heroes and creeps, 1200 speed, 0.1 s between
// bounces, 14 s cooldown (12 here). The
// look is Dota's witchdoctor_cask chasing each unit (core/homing: CP1 the
// unit, CP2 the speed) and witchdoctor_cask_explosion where it lands, with
// Paralyzing_Cask_Cast and _Bounce.
import { after } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, playIf } from '../../../core/dotafx'
import { sound, soundAtPoint } from '../../../core/effects'
import { homing } from '../../../core/homing'
import { stun } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { chest, pickTarget } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const range = 700
const bounceRange = 575
const bounces = 6
const baseDamage = 100
const perBounce = 20
const stunSeconds = 0.8
const speed = 1200
const bounceDelay = 0.1
const cask = dotaFx('particles/units/heroes/hero_witchdoctor/witchdoctor_cask.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const burst = dotaOnly('particles/units/heroes/hero_witchdoctor/witchdoctor_cask_explosion.vpcf')
const SOUND = {
  cast: dotaSound('Hero_WitchDoctor.Paralyzing_Cask_Cast', 'Abrams.Melee.Swing'),
  bounce: dotaSound('Hero_WitchDoctor.Paralyzing_Cask_Bounce', 'Damage.Send.Crit'),
}

export const paralyzingCask: SimpleSpell = {
  id: 'paralyzing_cask',
  name: 'Paralyzing Cask',
  short: `A cask that hits an enemy then bounces ${bounces} times between enemies: each hit stuns ${stunSeconds}s and deals ${baseDamage}, +${perBounce} a bounce.`,
  cooldown: 12,
  color: '#8ac04a',
  icon: dotaIcon('witch_doctor_paralyzing_cask'),
  anim: 'paralyzing_cask_anim',
  animSeconds: 0.5,
  cast(ctx) {
    const first = pickTarget(ctx, range, 12)
    if (!first) return 'No enemy to throw at'
    const { player, team } = ctx
    sound(ctx.pawn.entity, SOUND.cast)
    const fly = (from: ReturnType<typeof chest>, target: number, n: number) =>
      homing({
        fx: cask,
        from,
        target,
        team,
        speed,
        arrive(at, alive) {
          playIf(burst, at, { points: { 3: at }, seconds: 2 })
          soundAtPoint(at, SOUND.bounce, 2)
          if (alive) {
            hurt(player, target, baseDamage + perBounce * n, 'Paralyzing Cask')
            stun(target, stunSeconds)
          }
          // n is the bounce this hit was: 0 the throw, then 1..bounces.
          if (n >= bounces) return
          const next = inRadius(team, at, bounceRange)
            .filter((t) => t.entity !== target)
            .sort((a, b) => Math.hypot(a.position.x - at.x, a.position.y - at.y) - Math.hypot(b.position.x - at.x, b.position.y - at.y))[0]
          if (next) after(bounceDelay, () => fly(at, next.entity, n + 1))
        },
      })
    fly(chest(ctx.pawn, 60), first.entity, 0)
    return true
  },
}
