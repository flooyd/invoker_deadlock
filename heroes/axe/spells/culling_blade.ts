// Culling Blade: Axe strikes the enemy in front of him. One with 475 health
// or less dies outright; then the blade's cooldown resets, and Axe and every
// allied hero within 900 run faster for 6 s. Anyone tougher takes 475.
//
// Dota's top level: 175 range (he swings from 300 here), a 475 kill
// threshold, 475 pure damage otherwise, +25% speed and armour for 6 s in
// 900 on a kill, 70 s cooldown (40 here). Haste is Deadlock's speed boost
// (`haste`). The look is Dota's: axe_culling_blade_kill on a kill (CP4 the
// victim), axe_culling_blade on a miss, axe_culling_blade_boost on each
// hastened ally, with Hero_Axe.Culling_Blade_Success or _Fail.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { haste } from '../../../core/status'
import { dotaIcon } from '../../../hud/icons'
import { alliedHeroes, pickTarget, vitals } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const range = 300
const threshold = 475
const boostRadius = 900
const boostSeconds = 6
const killFx = dotaFx('particles/units/heroes/hero_axe/axe_culling_blade_kill.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const missFx = dotaOnly('particles/units/heroes/hero_axe/axe_culling_blade.vpcf')
const boostFx = dotaOnly('particles/units/heroes/hero_axe/axe_culling_blade_boost.vpcf')
const SOUND = {
  kill: dotaSound('Hero_Axe.Culling_Blade_Success', 'Damage.Send.Crit', 'ult'),
  miss: dotaSound('Hero_Axe.Culling_Blade_Fail', 'Abrams.Melee.Swing', 'ult'),
}

export const cullingBlade: SimpleSpell = {
  id: 'culling_blade',
  name: 'Culling Blade',
  short: `Strike the enemy in front: at ${threshold} health or less it dies (cooldown resets, allies near run faster); otherwise ${threshold} damage.`,
  cooldown: 40,
  color: '#a01818',
  icon: dotaIcon('axe_culling_blade'),
  anim: 'culling_blade_anim',
  animSeconds: 0.6,
  manualCooldown: true,
  cast(ctx) {
    const target = pickTarget(ctx, range, 20)
    if (!target) return 'No enemy in reach'
    const health = vitals(target.entity)?.health ?? Infinity
    if (health <= threshold) {
      play(killFx, target.position, { points: { 4: target.position }, seconds: 3 })
      sound(target.entity, SOUND.kill)
      hurt(ctx.player, target.entity, health + 1, 'Culling Blade')
      for (const ally of alliedHeroes(ctx.team, ctx.pawn.position, boostRadius)) {
        haste(ally.entity, boostSeconds)
        playIf(boostFx, ally.position, { parent: ally.entity, points: { 1: ally.position }, seconds: boostSeconds })
      }
      ctx.hero.say('Culled!', 1.5)
      // A kill resets the cooldown, as in Dota.
      return true
    }
    playIf(missFx, target.position, { parent: target.entity, seconds: 2 })
    sound(target.entity, SOUND.miss)
    hurt(ctx.player, target.entity, threshold, 'Culling Blade')
    ctx.hero.startCooldown('culling_blade', 40)
    return true
  },
}
