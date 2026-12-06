// Strafe: Clinkz looses arrows far faster for 3.5 s; his Skeleton Archers
// within 1200 shoot faster and further too. Casting it doesn't break
// Skeleton Walk.
//
// Dota's top level: +240 attack speed and +200 attack range for 3.5 s, 15 s
// cooldown (12 here); archers within 1200 get 40% of the attack speed and the
// range. Scaled like Bloodrage (+130 attack speed is 60% faster here), +240
// is 2.1x his fire rate. A shooter's attack already reaches 3500, so the
// range is the archers' only. The look is Dota's clinkz_strafe on his model
// for the whole burst, with Hero_Clinkz.Strafe.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { dotaIcon } from '../../../hud/icons'
import type { HeroRuntime, SimpleSpell } from '../../simple'
import { bonesOf } from '../archers'

const seconds = 3.5
const speed = 2.1
const burst = dotaFx('particles/units/heroes/hero_clinkz/clinkz_strafe.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf')
const strafeSound = dotaSound('Hero_Clinkz.Strafe', 'Hornet.Assassinate.Zoom.In')

function shownOf(hero: HeroRuntime): { fx?: Played } {
  return hero.state<{ fx?: Played }>('strafe', () => ({}))
}

function end(hero: HeroRuntime): void {
  const b = bonesOf(hero)
  b.strafeUntil = 0
  const s = shownOf(hero)
  s.fx?.remove()
  s.fx = undefined
  hero.setAttackSpeed(1)
  hero.note('strafe', undefined)
}

export const strafe: SimpleSpell = {
  id: 'strafe',
  name: 'Strafe',
  short: `${seconds}s: you shoot ${speed}x as fast; your archers shoot faster and further.`,
  cooldown: 12,
  color: '#ff8a3a',
  icon: dotaIcon('clinkz_strafe'),
  cast(ctx) {
    end(ctx.hero)
    bonesOf(ctx.hero).strafeUntil = ctx.now + seconds
    ctx.hero.setAttackSpeed(speed)
    shownOf(ctx.hero).fx = play(burst, ctx.pawn.position, { parent: ctx.hero.look?.modelEntity ?? ctx.pawn.entity, seconds })
    sound(ctx.pawn.entity, strafeSound)
    return true
  },
  frame(ctx) {
    const b = bonesOf(ctx.hero)
    if (b.strafeUntil === 0) return
    if (ctx.now >= b.strafeUntil) return end(ctx.hero)
    ctx.hero.note('strafe', `${(b.strafeUntil - ctx.now).toFixed(1)}s`)
  },
  died(hero) {
    end(hero)
  },
  dispose(hero) {
    end(hero)
  },
}
