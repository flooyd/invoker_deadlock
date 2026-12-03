// Summon Razorback: Beastmaster calls his boar to fight beside him for 60 s.
// It spits poison that slows its target 34% for 3 s. Calling again replaces
// it.
//
// Dota's top level: 60 s, 750 health, 75 damage, 34% slow for 3 s, 30 s
// cooldown. The boar is a unit on the mob AI (mobs/kinds.ts `razorback`:
// Dota's beastmaster_beast model and its beastmaster_boar_attack spit). The
// look is Dota's beastmaster_call_boar where it appears, with Call.Boar.
import { floorAt } from '../../../core/aim'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { add, flat, rotateFlat, scale, yawOf } from '../../../core/math'
import { removeUnit, spawnUnit, unitOf } from '../../../mobs/ai'
import { kinds } from '../../../mobs/kinds'
import { dotaIcon } from '../../../hud/icons'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const seconds = 60
const call = dotaFx('particles/units/heroes/hero_beastmaster/beastmaster_call_boar.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const callSound = dotaSound('Hero_Beastmaster.Call.Boar', 'Abrams.Melee.Swing')

function boarOf(hero: HeroRuntime): { unit?: number } {
  return hero.state<{ unit?: number }>('razorback', () => ({}))
}

function dismiss(hero: HeroRuntime): void {
  const b = boarOf(hero)
  const u = b.unit !== undefined ? unitOf(b.unit) : undefined
  if (u) removeUnit(u)
  b.unit = undefined
}

export const summonRazorback: SimpleSpell = {
  id: 'summon_razorback',
  name: 'Summon Razorback',
  short: `Your boar fights beside you for ${seconds}s; its spit slows 34% for 3s.`,
  cooldown: 30,
  color: '#8b5a2b',
  icon: dotaIcon('beastmaster_summon_razorback'),
  anim: 'cast2_call_boar',
  animSeconds: 0.4,
  cast(ctx) {
    dismiss(ctx.hero)
    const facing = flat(ctx.aim(300).dir)
    const guess = add(ctx.pawn.position, scale(rotateFlat(facing, -60), 140))
    const at = floorAt(guess, 150, 300) ?? guess
    const u = spawnUnit(kinds.razorback, ctx.team, at, { owner: ctx.player, seconds, yaw: yawOf(facing) })
    if (!u) return 'The boar could not come here'
    boarOf(ctx.hero).unit = u.npc.entity
    play(call, at, { seconds: 2 })
    sound(ctx.pawn.entity, callSound)
    return true
  },
  died(hero) {
    dismiss(hero)
  },
  dispose(hero) {
    dismiss(hero)
  },
}
