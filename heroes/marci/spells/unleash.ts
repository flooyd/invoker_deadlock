// Unleash: for 16 s Marci fights in a fury. Her fists fly four times as
// fast in combos of five; the last blow of each combo sends out a pulse that
// deals 150 and slows by 30% every enemy within 400 of her target, and she
// catches her breath for 1.5 s before the next combo. She also runs faster.
//
// Dota's top level: 16 s, combos of 5, +1150 attack speed (x4 here), 800
// pulse radius (400 here: Dota's is the fury's search radius, the pulse
// itself is small), 150 pulse damage, 30% slow for 2 s, 1.5 s recovery,
// +15% move speed (Deadlock's speed boost), 60 s cooldown (50 here). The look
// is Dota's marci_unleash_cast as she casts, marci_unleash_buff on her
// hands, the fury attacks (marci_unleash_fury_attack_a/b) and
// marci_unleash_pulse at each combo's end (CP1.x its radius), with
// Unleash.Cast, Unleash.Charged and Unleash.Pulse.
import { after } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { haste, slow } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const seconds = 16
const combo = 5
const speed = 4
const recover = 1.5
const pulseRadius = 400
const pulseDamage = 150
const slowFactor = 0.7
const castFx = dotaFx('particles/units/heroes/hero_marci/marci_unleash_cast.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const buff = dotaOnly('particles/units/heroes/hero_marci/marci_unleash_buff.vpcf')
const pulse = dotaOnly('particles/units/heroes/hero_marci/marci_unleash_pulse.vpcf')
const furyAnims = ['marci_unleash_fury_attack_a', 'marci_unleash_fury_attack_b'] as const
const SOUND = {
  cast: dotaSound('Hero_Marci.Unleash.Cast', 'Abrams.Melee.Swing', 'ult'),
  charged: dotaSound('Hero_Marci.Unleash.Charged', ''),
  pulse: dotaSound('Hero_Marci.Unleash.Pulse', 'Damage.Send.Crit'),
}

interface FuryState {
  until: number
  hits: number
  shown?: Played
}

function furyOf(hero: HeroRuntime): FuryState {
  return hero.state<FuryState>('unleash', () => ({ until: 0, hits: 0 }))
}

function calm(hero: HeroRuntime): void {
  const f = furyOf(hero)
  f.until = 0
  f.hits = 0
  f.shown?.remove()
  f.shown = undefined
  hero.setAttackSpeed(1)
  hero.setAttackAnims(undefined)
  hero.note('unleash', undefined)
}

export const unleash: SimpleSpell = {
  id: 'unleash',
  name: 'Unleash',
  short: `For ${seconds}s attack ${speed}x as fast in combos of ${combo}; each combo ends in a pulse: ${pulseDamage} and a slow within ${pulseRadius}u.`,
  cooldown: 50,
  color: '#ff6a30',
  icon: dotaIcon('marci_unleash'),
  anim: 'marci_cast_unleash',
  animSeconds: 0.5,
  cast(ctx) {
    calm(ctx.hero)
    const f = furyOf(ctx.hero)
    f.until = ctx.now + seconds
    play(castFx, ctx.pawn.position, { parent: ctx.pawn.entity, seconds: 1.5 })
    f.shown = playIf(buff, ctx.pawn.position, { parent: ctx.pawn.entity, seconds })
    sound(ctx.pawn.entity, SOUND.cast)
    haste(ctx.pawn.entity, seconds)
    ctx.hero.setAttackSpeed(speed)
    ctx.hero.setAttackAnims(furyAnims)
    ctx.hero.note('unleash', `0/${combo}`)
    return true
  },
  attackHit(target, ctx) {
    const f = furyOf(ctx.hero)
    if (ctx.now >= f.until) return
    f.hits++
    ctx.hero.note('unleash', `${f.hits}/${combo}`)
    if (f.hits < combo) return
    f.hits = 0
    playIf(pulse, target.position, { points: { 1: { x: pulseRadius, y: pulseRadius, z: pulseRadius } }, seconds: 1.5 })
    sound(target.entity, SOUND.pulse)
    for (const t of inRadius(ctx.team, target.position, pulseRadius)) {
      hurt(ctx.player, t.entity, pulseDamage, 'Unleash pulse')
      slow(t.entity, 2, slowFactor)
    }
    // A breath between combos, then the fists are charged again.
    ctx.hero.holdAttack(ctx.now + recover)
    const hero = ctx.hero
    const entity = ctx.pawn.entity
    const until = f.until
    after(recover, () => {
      if (furyOf(hero).until === until) sound(entity, SOUND.charged)
    })
  },
  frame(ctx) {
    const f = furyOf(ctx.hero)
    if (f.until > 0 && ctx.now >= f.until) calm(ctx.hero)
  },
  died(hero) {
    calm(hero)
  },
  dispose(hero) {
    calm(hero)
  },
}
