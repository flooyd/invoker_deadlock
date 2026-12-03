// Headshot (passive): Sniper's shots sometimes land as headshots, dealing
// extra damage, knocking the target back a little and slowing it for a
// moment. During Take Aim every shot is a headshot. Dota's top level: 40%,
// +110 damage, knocked back 50 and stopped (a 100% slow) for 0.5 s.
import { dotaFx, play } from '../../../core/dotafx'
import { flat, scale, sub } from '../../../core/math'
import { push, slow } from '../../../core/status'
import { dotaIcon } from '../../../hud/icons'
import type { SimpleSpell } from '../../simple'
import { takingAim } from './take_aim'

const chance = 0.4
const bonus = 110
const slowSeconds = 0.5
const knockback = 50
const slowFx = dotaFx('particles/units/heroes/hero_sniper/sniper_headshot_slow.vpcf', 'particles/generic/generic_slow_debuff.vpcf')

export const headshot: SimpleSpell = {
  id: 'headshot',
  name: 'Headshot',
  short: `Passive: ${chance * 100}% of shots deal +${bonus}, knock back and slow (100% during Take Aim).`,
  cooldown: 0,
  color: '#c8b070',
  icon: dotaIcon('sniper_headshot'),
  passive: true,
  cast: () => 'Headshot is passive',
  modifyAttack(amount, target, ctx) {
    if (!takingAim(ctx.hero, ctx.now) && Math.random() >= chance) return amount
    ctx.hero.state('headshot', () => ({ target: 0 })).target = target.entity
    return amount + bonus
  },
  attackHit(target, ctx) {
    const s = ctx.hero.state('headshot', () => ({ target: 0 }))
    if (s.target !== target.entity) return
    s.target = 0
    slow(target.entity, slowSeconds, 0.1)
    play(slowFx, target.position, { parent: target.entity, seconds: slowSeconds + 0.5 })
    // Knocked back, more the closer they are (only mobs can be pushed).
    if (target.kind === 'mob') {
      const away = flat(sub(target.position, ctx.pawn.position))
      push(target.entity, scale(away, knockback / 0.2), 0.2)
    }
  },
}
