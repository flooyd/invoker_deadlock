// Bloodrage: Bloodseeker works himself into a rage for 8 s: his attacks come
// 60% faster and his spells (Blood Rite, Rupture) hit 24% harder, while the
// rage eats 1.2% of his max health a second.
//
// Dota's top level: 8 s, +130 attack speed, +24% spell amplification, 1.2%
// max health a second, 8 s cooldown (8 here). Dota can cast it on an ally;
// the mod can't change another player's attack speed, so it is self only.
// The drain stops at 1 health. The look is Dota's bloodseeker_bloodrage on
// him, with bloodRage.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { dotaIcon } from '../../../hud/icons'
import { hurtSelf } from '../../common'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const seconds = 8
const speed = 1.6
const amp = 1.24
const drainPerSecond = 0.012
const rage = dotaFx('particles/units/heroes/hero_bloodseeker/bloodseeker_bloodrage.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const rageSound = dotaSound('hero_bloodseeker.bloodRage', 'Abrams.Melee.Swing')

interface RageState {
  until: number
  next: number
  shown?: Played
}

function rageOf(hero: HeroRuntime): RageState {
  return hero.state<RageState>('bloodrage', () => ({ until: 0, next: 0 }))
}

/** bloodAmp is how much harder Bloodseeker's spells hit now (1.24 in a rage). */
export function bloodAmp(hero: HeroRuntime, now: number): number {
  return now < rageOf(hero).until ? amp : 1
}

function calm(hero: HeroRuntime): void {
  const r = rageOf(hero)
  if (r.until === 0) return
  r.until = 0
  r.shown?.remove()
  r.shown = undefined
  hero.setAttackSpeed(1)
  hero.note('bloodrage', undefined)
}

export const bloodrage: SimpleSpell = {
  id: 'bloodrage',
  name: 'Bloodrage',
  short: `${seconds}s rage: attacks ${Math.round((speed - 1) * 100)}% faster, spells +${Math.round((amp - 1) * 100)}%; costs ${drainPerSecond * 100}% max health a second.`,
  cooldown: 8,
  color: '#c0102a',
  icon: dotaIcon('bloodseeker_bloodrage'),
  anim: 'cast1_bloodrage_self',
  animSeconds: 0.4,
  cast(ctx) {
    calm(ctx.hero)
    const r = rageOf(ctx.hero)
    r.until = ctx.now + seconds
    r.next = ctx.now + 0.5
    r.shown = play(rage, ctx.pawn.position, { parent: ctx.pawn.entity, seconds })
    sound(ctx.pawn.entity, rageSound)
    ctx.hero.setAttackSpeed(speed)
    return true
  },
  frame(ctx) {
    const r = rageOf(ctx.hero)
    if (r.until === 0) return
    if (ctx.now >= r.until) return calm(ctx.hero)
    ctx.hero.note('bloodrage', `${Math.ceil(r.until - ctx.now)}s`)
    if (ctx.now < r.next) return
    r.next += 0.5
    hurtSelf(ctx, (ctx.pawn.maxHealth * drainPerSecond) / 2)
  },
  died(hero) {
    calm(hero)
  },
  dispose(hero) {
    calm(hero)
  },
}
