// Berserker's Call: Axe roars, and every enemy within 330 must fight him for
// 3 s. Mobs attack only him (`taunt`); a hero can't be made to attack, so it
// is rooted and silenced instead (as Duel does). While the call lasts his
// armour is up: he takes 35% less damage.
//
// Dota's top level: 315 radius, 3 s, +15 armour (about 47% less physical
// damage in Dota; 35% of all damage here), 12 s cooldown (14 here). The look
// is Dota's axe_beserkers_call_owner on Axe (CP1 his position, CP2 the
// radius) and axe_beserkers_call_hero_effect on each one called, with
// Hero_Axe.Berserkers_Call.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { root, silence, taunt } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const radius = 330
const seconds = 3
const cut = 0.35
const roar = dotaFx('particles/units/heroes/hero_axe/axe_beserkers_call_owner.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const called = dotaOnly('particles/units/heroes/hero_axe/axe_beserkers_call_hero_effect.vpcf')
const callSound = dotaSound('Hero_Axe.Berserkers_Call', 'Abrams.Melee.Swing')

function callOf(hero: HeroRuntime): { until: number } {
  return hero.state('berserkers_call', () => ({ until: 0 }))
}

/** calling reports whether Axe's Berserker's Call is still on (Counter Helix spins more under it in the cinema). */
export function calling(hero: HeroRuntime, now: number): boolean {
  return now < callOf(hero).until
}

export const berserkersCall: SimpleSpell = {
  id: 'berserkers_call',
  name: "Berserker's Call",
  short: `Every enemy within ${radius}u must fight you for ${seconds}s (heroes are rooted and silenced); you take ${cut * 100}% less damage meanwhile.`,
  cooldown: 14,
  color: '#d0402a',
  icon: dotaIcon('axe_berserkers_call'),
  anim: 'berserkers_call',
  animSeconds: 0.4,
  cast(ctx) {
    const at = ctx.pawn.position
    play(roar, at, { parent: ctx.pawn.entity, points: { 1: at, 2: { x: radius, y: radius, z: radius } }, seconds: 1.5 })
    sound(ctx.pawn.entity, callSound)
    callOf(ctx.hero).until = ctx.now + seconds
    let n = 0
    for (const t of inRadius(ctx.team, at, radius)) {
      n++
      taunt(t.entity, ctx.pawn.entity, seconds)
      root(t.entity, seconds)
      silence(t.entity, seconds)
      playIf(called, t.position, { parent: t.entity, seconds })
    }
    ctx.hero.say(n ? `${n} called` : 'Come and get it!', 1.2)
    return true
  },
  incoming(amount, _hit, ctx) {
    return calling(ctx.hero, ctx.now) ? amount * (1 - cut) : amount
  },
}
