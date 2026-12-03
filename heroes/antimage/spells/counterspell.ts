// Counterspell: Anti-Mage shrugs off 15% of every blow all the time. Cast,
// an anti-magic shell surrounds him for 1.5 s: everything that would hurt
// him is blocked, and turned back on whoever sent it.
//
// Dota's top level: 35% magic resistance passively; 1.3 s (1.5 here) of a
// shell that blocks and reflects targeted spells, 3 s cooldown (6 here).
// The mod can't tell a spell from an attack, so the resistance is 15% of all
// damage and the shell turns back every blow. The look is Dota's
// antimage_counter on him (CP1.x its size) and antimage_spellshield_reflect
// at each turned blow, with Counterspell.Cast and .Target (.Absorb's audio isn't in the pak).
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const resist = 0.15
const seconds = 1.5
const shell = dotaFx('particles/units/heroes/hero_antimage/antimage_counter.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const turned = dotaOnly('particles/units/heroes/hero_antimage/antimage_spellshield_reflect.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Antimage.Counterspell.Cast', 'Abrams.Melee.Swing'),
  absorb: dotaSound('Hero_Antimage.Counterspell.Target', ''),
}

interface ShellState {
  until: number
  shown?: Played
}

function shellOf(hero: HeroRuntime): ShellState {
  return hero.state<ShellState>('counterspell', () => ({ until: 0 }))
}

export const counterspell: SimpleSpell = {
  id: 'counterspell',
  name: 'Counterspell',
  short: `Passive: ${resist * 100}% less damage. Cast: for ${seconds}s every blow on you is blocked and sent back.`,
  cooldown: 6,
  color: '#9fd3ff',
  icon: dotaIcon('antimage_counterspell'),
  anim: 'cast_counterspell_gesture',
  animSeconds: 0.2,
  cast(ctx) {
    const s = shellOf(ctx.hero)
    s.shown?.remove()
    s.until = ctx.now + seconds
    s.shown = play(shell, ctx.pawn.position, { parent: ctx.pawn.entity, points: { 1: { x: 100, y: 100, z: 100 } }, seconds })
    sound(ctx.pawn.entity, SOUND.cast)
    return true
  },
  incoming(amount, hit, ctx) {
    if (ctx.now >= shellOf(ctx.hero).until) return amount * (1 - resist)
    playIf(turned, ctx.pawn.position, { parent: ctx.pawn.entity, seconds: 1 })
    sound(ctx.pawn.entity, SOUND.absorb)
    if (hit.attacker && findTarget(ctx.team, hit.attacker)) hurt(ctx.player, hit.attacker, amount, 'Counterspell')
    return 0
  },
}
