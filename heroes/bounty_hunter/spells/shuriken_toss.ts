// Shuriken Toss: Bounty Hunter hurls a shuriken at the enemy under the
// crosshair: 310 damage and a 0.35 s full stop. From a tracked enemy it
// bounces on to every other tracked enemy within 1200, each hit once.
//
// Dota's top level: 525 range, 310 damage, 100% slow for 0.35 s, 1000
// speed, bounces among Tracked units within 1200, 5 s cooldown. Track
// amplifies it. Casting it ends Shadow Walk, as any spell but Track does.
// The look is Dota's bounty_hunter_suriken_toss flying to each (core/homing)
// and bounty_hunter_suriken_impact where it hits, with Shuriken and
// Shuriken.Impact.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, playIf } from '../../../core/dotafx'
import { homing } from '../../../core/homing'
import { sound } from '../../../core/effects'
import { flatDistance } from '../../../core/math'
import { slow } from '../../../core/status'
import { enemiesOf, findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import type { Player, Vector } from 'modlock'
import { handOf, pickTarget } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'
import { isTracked, trackAmp } from './track'

const range = 525
const damage = 310
const stopSeconds = 0.35
const speed = 1000
const bounce = 1200
const star = dotaFx('particles/units/heroes/hero_bounty_hunter/bounty_hunter_suriken_toss.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const impact = dotaOnly('particles/units/heroes/hero_bounty_hunter/bounty_hunter_suriken_impact.vpcf')
const SOUND = {
  toss: dotaSound('Hero_BountyHunter.Shuriken', 'Abrams.Melee.Swing'),
  hit: dotaSound('Hero_BountyHunter.Shuriken.Impact', 'Damage.Send.Crit'),
}

/** fly sends a shuriken from `from` to target, then on to the next tracked enemy not yet struck. */
function fly(player: Player, team: number, from: Vector, target: number, struck: Set<number>): void {
  struck.add(target)
  homing({
    fx: star,
    from,
    target,
    team,
    speed,
    arrive(at, alive) {
      if (!alive) return
      playIf(impact, at, { seconds: 1 })
      sound(target, SOUND.hit)
      hurt(player, target, damage * trackAmp(target), 'Shuriken Toss')
      slow(target, stopSeconds, 0)
      if (!isTracked(target)) return
      const here = findTarget(team, target)?.position ?? at
      const next = enemiesOf(team)
        .filter((t) => !struck.has(t.entity) && isTracked(t.entity) && flatDistance(t.position, here) <= bounce)
        .sort((a, b) => flatDistance(a.position, here) - flatDistance(b.position, here))[0]
      if (next) fly(player, team, at, next.entity, struck)
    },
  })
}

export const shurikenToss: SimpleSpell = {
  id: 'shuriken_toss',
  name: 'Shuriken Toss',
  short: `A shuriken at an enemy: ${damage} and a ${stopSeconds}s stop; it bounces between tracked enemies.`,
  cooldown: 5,
  color: '#c0c0c0',
  icon: dotaIcon('bounty_hunter_shuriken_toss'),
  anim: 'shuriken_toss_anim',
  animSeconds: 0.4,
  cast(ctx) {
    const target = pickTarget(ctx, range, 15)
    if (!target) return 'No enemy in range'
    sound(ctx.pawn.entity, SOUND.toss)
    fly(ctx.player, ctx.team, handOf(ctx), target.entity, new Set())
    return true
  },
}
