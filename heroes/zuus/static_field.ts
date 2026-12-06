// Static Field, Zeus's innate: every time one of his spells damages an enemy,
// the static on it bursts for 5% of the health it had before the hit.
//
// Dota: zuus_static_field (innate, passive), 3.45% of current health +0.05%
// a hero level (4.9% at level 30), magical, from his damaging abilities only
// (not his attacks). Here a flat 5%. It is no key of its own: the four
// spells call zap() instead of hurt(), and the hero's greeting names it.
// The look is Dota's zuus_static_field crackling on the unit, with
// Hero_Zuus.StaticField.
import type { Player, Vector } from 'modlock'

import { dotaSound } from '../../core/dotasound'
import { dotaOnly, playIf } from '../../core/dotafx'
import { sound } from '../../core/effects'
import { vitals } from '../common'
import { hurt } from '../spell'

/** staticPct is the share of the unit's current health Static Field takes. */
export const staticPct = 0.05
const field = dotaOnly('particles/units/heroes/hero_zuus/zuus_static_field.vpcf')
const fieldSound = dotaSound('Hero_Zuus.StaticField', '')

/**
 * zap deals a Zeus spell's damage (label names it for /dmg), then Static
 * Field's share of the health the unit had just before.
 */
export function zap(player: Player, target: { readonly entity: number; readonly position: Vector }, amount: number, label: string): void {
  const before = vitals(target.entity)
  hurt(player, target.entity, amount, label)
  if (!before || before.health <= 0) return
  hurt(player, target.entity, Math.max(1, before.health * staticPct), 'Static Field')
  playIf(field, target.position, { parent: target.entity, seconds: 1 })
  sound(target.entity, fieldSound)
}
