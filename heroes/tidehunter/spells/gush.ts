// Gush: Tidehunter hurls a gush of water at the enemy in front of him. It
// lands for 280, slows the unit 40% for 4 s and strips its armor: for those
// 4 s every attack on it (his, his allies', the mobs') hits 26% harder.
//
// Dota's top level: 700 range, 0.3 s cast point, projectile 2500 a second,
// 280 damage, -40% movement, -6 armor for 4 s, 12 s cooldown (9 here, a
// shooter's pace). The mod has no armor; -6 armor is about 26% more
// physical damage in Dota, so it is +26% to attacks (a hit filter in
// core/hits.ts, kind 'attack'). The look is Dota's: tidehunter_gush chases
// the unit (core/homing: CP1 the unit, CP2.x the speed),
// tidehunter_gush_splash bursts on it (CP3 the point) and
// tidehunter_gush_slow drips on it while it lasts (CP3 locked to it), with Ability.GushCast and Ability.GushImpact.
import type { Vector } from 'modlock'

import { now } from '../../../core/clock'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, playIf, type Played } from '../../../core/dotafx'
import { addTicker, sound } from '../../../core/effects'
import { addHitFilter } from '../../../core/hits'
import { homing } from '../../../core/homing'
import { slow } from '../../../core/status'
import { dotaIcon } from '../../../hud/icons'
import { handOf, pickTarget } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const range = 700
const speed = 2500
const damage = 280
const seconds = 4
const slowFactor = 0.6
/** armorAmp: Dota's -6 armor is about 26% more physical damage. */
const armorAmp = 1.26
const wave = dotaFx('particles/units/heroes/hero_tidehunter/tidehunter_gush.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const splash = dotaOnly('particles/units/heroes/hero_tidehunter/tidehunter_gush_splash.vpcf')
const drip = dotaOnly('particles/units/heroes/hero_tidehunter/tidehunter_gush_slow.vpcf')
const SOUND = {
  cast: dotaSound('Ability.GushCast', 'Abrams.Melee.Swing'),
  impact: dotaSound('Ability.GushImpact', 'Damage.Receive.Poison'),
}

/** gushed are the units whose armor Gush has stripped, until when. */
const gushed = new Map<number, number>()
/** soaked is the dripping look on each gushed unit (its CP3 locks to the unit, which Marks can't set). */
const soaked = new Map<number, Played>()

function soak(entity: number, at: Vector, until: number): void {
  if (soaked.has(entity)) return
  const look = playIf(drip, at, { parent: entity, follow: { 3: entity } })
  if (!look) return
  soaked.set(entity, look)
  addTicker((t) => {
    if (soaked.get(entity) !== look) return false
    if (t < (gushed.get(entity) ?? until)) return true
    look.remove()
    soaked.delete(entity)
    return false
  })
}

// Attacks on a gushed unit hit harder, whoever deals them.
addHitFilter((victim, amount, _attacker, kind) => {
  const until = gushed.get(victim)
  if (until === undefined) return amount
  if (now() >= until) {
    gushed.delete(victim)
    return amount
  }
  return kind === 'attack' ? amount * armorAmp : amount
})

export const gush: SimpleSpell = {
  id: 'gush',
  name: 'Gush',
  short: `A gush of water at the enemy in front: ${damage} dmg, ${Math.round((1 - slowFactor) * 100)}% slow and attacks on it +${Math.round((armorAmp - 1) * 100)}% for ${seconds}s.`,
  cooldown: 9,
  color: '#3fa9e0',
  icon: dotaIcon('tidehunter_gush'),
  anim: 'gush_anim',
  animSeconds: 0.6,
  cast(ctx) {
    const target = pickTarget(ctx, range, 12)
    if (!target) return 'No enemy to gush'
    const { player } = ctx
    sound(ctx.pawn.entity, SOUND.cast)
    homing({
      fx: wave,
      from: handOf(ctx),
      target: target.entity,
      team: ctx.team,
      speed,
      arrive(at, alive) {
        playIf(splash, at, { points: { 3: at }, seconds: 2 })
        if (!alive) return
        sound(target.entity, SOUND.impact)
        hurt(player, target.entity, damage, 'Gush')
        slow(target.entity, seconds, slowFactor)
        const until = now() + seconds
        gushed.set(target.entity, until)
        soak(target.entity, target.position, until)
      },
    })
    return true
  },
  dispose() {
    for (const look of soaked.values()) look.remove()
    soaked.clear()
  },
}
