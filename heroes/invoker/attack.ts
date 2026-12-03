// Invoker's attack: instead of Seven's gun, hold fire to throw magic orbs at
// the crosshair, alternating his two attack animations. The orb is Dota's own
// attack particle (invoker_base_attack), which steers itself to a point the
// mod leads it with (core/projectile.ts, steer) and bursts when removed. The
// Deadlock projectiles after it are the stand-ins from before; `/invoker orb`
// cycles through the looks.
import type { Vector } from 'modlock'

import { declare } from '../../core/effects'
import { DOTA, SOUND } from './fx'

export interface OrbLook {
  readonly name: string
  readonly fly: string
  /** impact plays where it lands; a steered orb's impact is its own end cap. */
  readonly impact: string
  /** steer: a Dota projectile, which flies itself toward a led point. */
  readonly steer?: boolean
}

export const orbLooks: readonly OrbLook[] = [
  ...(DOTA.attack ? [{ name: "Dota's orb", fly: DOTA.attack, impact: '', steer: true }] : []),
  {
    name: 'dazzling orb',
    fly: declare('particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
    impact: declare('particles/abilities/unicorn/unicorn_ball_impact.vpcf'),
  },
  {
    name: 'spirit sap',
    fly: declare('particles/upgrades/spirit_sap_projectile.vpcf'),
    impact: declare('particles/upgrades/spirit_sap_impact.vpcf'),
  },
  {
    name: 'familiar orb',
    fly: declare('particles/abilities/familiar/familiar_weapon_orb.vpcf'),
    impact: declare('particles/abilities/unicorn/unicorn_ball_impact.vpcf'),
  },
  {
    name: 'hex fire bolt',
    fly: declare('particles/abilities/baba/baba_hexing_bolt_fire_projectile.vpcf'),
    impact: declare('particles/abilities/bookworm/bookworm_dragonfire_impact.vpcf'),
  },
  {
    name: 'dragonfire',
    fly: declare('particles/abilities/bookworm/bookworm_dragonfire_projectile.vpcf'),
    impact: declare('particles/abilities/bookworm/bookworm_dragonfire_impact.vpcf'),
  },
]

export const attackTuning = {
  /** interval is seconds between orbs; Alacrity uses alacrityInterval. */
  interval: 0.42,
  alacrityInterval: 0.24,
  damage: 42,
  speed: 2600,
  range: 3500,
  radius: 42,
  castSound: SOUND.attack,
  hitSound: SOUND.attackHit,
  anims: ['attack_anim', 'attack2_anim'] as const,
}

/**
 * handPosition guesses where Invoker's casting hand is: chest height, a
 * little forward and to the right of the hero (the model's own attachment
 * points aren't readable from the server).
 */
export function handPosition(feet: Vector, yaw: number, right: boolean): Vector {
  const r = (yaw * Math.PI) / 180
  const fx = Math.cos(r)
  const fy = Math.sin(r)
  const side = right ? -1 : 1 // +90 degrees is left
  return {
    x: feet.x + fx * 28 + -fy * 16 * side,
    y: feet.y + fy * 28 + fx * 16 * side,
    z: feet.z + 62,
  }
}
