// Ransack (passive): every Meepo's blow steals health. It deals 16 more
// damage and heals each other Meepo for as much: Meepo's own blows heal his
// clones, a clone's blows heal Meepo and the other clones.
//
// Dota's top level: 16 health stolen from heroes, 60% of it from creeps
// (the mod's mobs), healing all the other Meepos. The look is Dota's
// meepo_ransack on the struck, with Ransack.
import type { Player } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaOnly, playIf } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import type { Target } from '../../../core/targeting'
import { allUnits } from '../../../mobs/ai'
import { dotaIcon } from '../../../hud/icons'
import type { SimpleSpell } from '../../simple'

const steal = 16
const fromCreeps = 0.6
const drained = dotaOnly('particles/units/heroes/hero_meepo/meepo_ransack.vpcf')
const ransackSound = dotaSound('Hero_Meepo.Ransack', '')

/** stolen is what one blow on target steals. */
function stolen(target: Target): number {
  return target.kind === 'hero' ? steal : Math.round(steal * fromCreeps)
}

/**
 * ransackHit is one Meepo's blow on target: the look and sound, and the heal
 * to every other Meepo of owner's (from is the striking clone, or undefined
 * for Meepo himself). It returns the stolen amount. A clone's damage in
 * mobs/kinds.ts already counts the stolen 16.
 */
export function ransackHit(owner: Player | undefined, target: Target, from?: number): number {
  const amount = stolen(target)
  playIf(drained, target.position, { parent: target.entity, seconds: 1 })
  sound(target.entity, ransackSound)
  if (!owner) return amount
  const pawn = owner.pawn()
  if (from !== undefined && pawn && pawn.health > 0 && pawn.health < pawn.maxHealth) owner.heal(amount)
  for (const u of allUnits()) {
    if (u.kind.id !== 'meepo_clone' || u.owner?.slot !== owner.slot || u.npc.entity === from) continue
    const s = u.npc.read()
    if (s && s.health > 0 && s.health < s.maxHealth) u.npc.setHealth(Math.min(s.maxHealth, s.health + amount), s.maxHealth)
  }
  return amount
}

export const ransack: SimpleSpell = {
  id: 'ransack',
  name: 'Ransack',
  short: `Passive: each Meepo's blow steals ${steal} health (${Math.round(steal * fromCreeps)} from creeps) and heals every other Meepo for it.`,
  cooldown: 0,
  passive: true,
  color: '#9dff8a',
  icon: dotaIcon('meepo_ransack'),
  cast() {
    return 'Ransack is passive'
  },
  modifyAttack(amount, target, ctx) {
    return amount + ransackHit(ctx.player, target)
  },
}
