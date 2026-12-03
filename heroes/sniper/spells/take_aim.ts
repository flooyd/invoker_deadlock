// Take Aim: Sniper steadies his rifle for a few seconds: every shot is a
// Headshot. Dota's top level: 3 s, 16 s cooldown, no faster firing (this
// used to add 50% attack speed, which Dota's doesn't). Dota also slows Sniper
// 65% and adds range; Modlock has no way to slow the player yet.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { dotaIcon } from '../../../hud/icons'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const seconds = 3
const aimFx = dotaFx('particles/units/heroes/hero_sniper/sniper_take_aim_overhead.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf')

function aimOf(hero: HeroRuntime): { until: number } {
  return hero.state('take_aim', () => ({ until: 0 }))
}

/** takingAim reports whether Take Aim is on (Headshot reads it). */
export function takingAim(hero: HeroRuntime, now: number): boolean {
  return now < aimOf(hero).until
}

export const takeAim: SimpleSpell = {
  id: 'take_aim',
  name: 'Take Aim',
  short: `${seconds}s: every shot is a Headshot.`,
  cooldown: 16,
  color: '#f0d080',
  icon: dotaIcon('sniper_take_aim'),
  cast(ctx) {
    aimOf(ctx.hero).until = ctx.now + seconds
    play(aimFx, ctx.pawn.position, { parent: ctx.pawn.entity, seconds })
    sound(ctx.pawn.entity, dotaSound('Hero_Sniper.TakeAim.Cast', 'Hornet.Assassinate.Zoom.In'))
    return true
  },
  frame(ctx) {
    const a = aimOf(ctx.hero)
    if (a.until === 0) return
    if (ctx.now >= a.until) {
      a.until = 0
      ctx.hero.note('take_aim', undefined)
      return
    }
    ctx.hero.note('take_aim', `${(a.until - ctx.now).toFixed(0)}s`)
  },
  died(hero) {
    aimOf(hero).until = 0
  },
}
