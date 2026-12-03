// Chemical Rage: for 30 s Alchemist's ogre goes into a rage: a dispel, his
// attacks come 70% faster (Dota's base attack time 1.7 -> 1.0), he heals 120
// a second and runs faster.
//
// Dota's top level: 30 s, BAT 1.0, +120 health a second, +40 move speed
// (Deadlock's speed boost), a basic dispel, 60 s cooldown (50 here). The
// ogre swings with his rage animations (ability_4_attack1-3). The look is
// Dota's alchemist_chemical_rage on him, with ChemicalRage.Cast and the
// rage's own attack sounds.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { cleanse, haste } from '../../../core/status'
import { dotaIcon } from '../../../hud/icons'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const seconds = 30
const speed = 1.7
const regen = 120
const rage = dotaFx('particles/units/heroes/hero_alchemist/alchemist_chemical_rage.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const castSound = dotaSound('Hero_Alchemist.ChemicalRage.Cast', 'Abrams.Melee.Swing', 'ult')
const rageAttacks = ['ability_4_attack1_anim', 'ability_4_attack2_anim', 'ability_4_attack3_anim'] as const

interface RageState {
  until: number
  next: number
  shown?: Played
}

function rageOf(hero: HeroRuntime): RageState {
  return hero.state<RageState>('chemical_rage', () => ({ until: 0, next: 0 }))
}

function calm(hero: HeroRuntime): void {
  const r = rageOf(hero)
  if (r.until === 0) return
  r.until = 0
  r.shown?.remove()
  r.shown = undefined
  hero.setAttackSpeed(1)
  hero.setAttackAnims(undefined)
  hero.note('chemical_rage', undefined)
}

export const chemicalRage: SimpleSpell = {
  id: 'chemical_rage',
  name: 'Chemical Rage',
  short: `${seconds}s: a dispel, attacks ${Math.round((speed - 1) * 100)}% faster, +${regen} health a second, and faster feet.`,
  cooldown: 50,
  color: '#ff4500',
  icon: dotaIcon('alchemist_chemical_rage'),
  anim: 'cast_berserk_potion_chemical_rage',
  animSeconds: 0.6,
  cast(ctx) {
    calm(ctx.hero)
    const r = rageOf(ctx.hero)
    r.until = ctx.now + seconds
    r.next = ctx.now + 0.5
    r.shown = play(rage, ctx.pawn.position, { parent: ctx.pawn.entity, points: { 1: ctx.pawn.position }, seconds })
    cleanse(ctx.pawn.entity)
    haste(ctx.pawn.entity, seconds)
    sound(ctx.pawn.entity, castSound)
    ctx.hero.setAttackSpeed(speed)
    ctx.hero.setAttackAnims(rageAttacks)
    return true
  },
  frame(ctx) {
    const r = rageOf(ctx.hero)
    if (r.until === 0) return
    if (ctx.now >= r.until) return calm(ctx.hero)
    ctx.hero.note('chemical_rage', `${Math.ceil(r.until - ctx.now)}s`)
    if (ctx.now < r.next) return
    r.next += 0.5
    if (ctx.pawn.health < ctx.pawn.maxHealth) ctx.player.heal(regen / 2)
  },
  died(hero) {
    calm(hero)
  },
  dispose(hero) {
    calm(hero)
  },
}
