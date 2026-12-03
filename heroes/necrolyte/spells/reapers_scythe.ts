// Reaper's Scythe: the scythe comes for the enemy under the crosshair. It is
// stunned for 1.5 s; then the blow lands for 0.9 x the health it is missing,
// so the lower it is, the harder it dies. A kill this way makes Necrophos'
// life stronger for good: +3 health regen a second, as Dota's top level.
//
// Dota's top level: 600 range, 95 s cooldown (the mod's ultimates are
// shorter). The look is Dota's: necrolyte_scythe_start reaches from the
// caster to the target (CP1), necrolyte_scythe swings on the target, with
// ReapersScythe.Cast on Necrophos and .Target on the victim.
import { after } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { stun } from '../../../core/status'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import { pickTarget, vitals } from '../../common'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const range = 700
const stunSeconds = 1.5
const perMissing = 0.9
const regenPerKill = 3
const reach = dotaFx('particles/units/heroes/hero_necrolyte/necrolyte_scythe_start.vpcf', 'particles/abilities/melee/melee_impact_heavy.vpcf')
const swing = dotaFx('particles/units/heroes/hero_necrolyte/necrolyte_scythe.vpcf', 'particles/abilities/melee/melee_impact_heavy.vpcf')
const castSound = dotaSound('Hero_Necrolyte.ReapersScythe.Cast', '', 'ult')
const targetSound = dotaSound('Hero_Necrolyte.ReapersScythe.Target', 'Viper.HookBlade.Impact', 'ult')

/** reaped is the regen kills with the scythe have earned, and when it next ticks. */
function reapedOf(hero: HeroRuntime): { regen: number; next: number } {
  return hero.state('reaped', () => ({ regen: 0, next: 0 }))
}

export const reapersScythe: SimpleSpell = {
  id: 'reapers_scythe',
  name: "Reaper's Scythe",
  short: `${stunSeconds}s stun, then ${perMissing} dmg per missing health; kills give +${regenPerKill} regen for good.`,
  cooldown: 60,
  color: '#3f9a5c',
  icon: dotaIcon('necrolyte_reapers_scythe'),
  anim: 'cast_ult_anim',
  animSeconds: 1,
  cast(ctx) {
    const target = pickTarget(ctx, range, 12)
    if (!target) return 'No enemy for the scythe'
    const { player, team, hero } = ctx
    stun(target.entity, stunSeconds)
    play(reach, ctx.pawn.position, { follow: { 1: target.entity }, seconds: stunSeconds })
    play(swing, target.position, { parent: target.entity, seconds: stunSeconds + 0.5 })
    sound(ctx.pawn.entity, castSound)
    sound(target.entity, targetSound)
    after(stunSeconds, () => {
      if (!findTarget(team, target.entity)) return
      const v = vitals(target.entity)
      if (!v) return
      const blow = Math.max(1, (v.max - v.health) * perMissing)
      hurt(player, target.entity, blow, "Reaper's Scythe")
      if (blow >= v.health) {
        const r = reapedOf(hero)
        r.regen += regenPerKill
        hero.say(`Reaped! +${r.regen} regen`, 2)
      }
    })
    return true
  },
  frame(ctx) {
    const r = reapedOf(ctx.hero)
    if (r.regen === 0) return
    ctx.hero.note('reapers_scythe', `+${r.regen} regen`)
    if (ctx.now < r.next) return
    r.next = ctx.now + 1
    if (ctx.pawn.health < ctx.pawn.maxHealth) ctx.player.heal(r.regen)
  },
}
