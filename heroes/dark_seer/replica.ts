// A replica: a copy of an enemy hero that fights for Dark Seer (Wall of
// Replica). It wears the hero's own Dota model and attacks as that hero does
// in Dota (melee swing or its projectile, from heroes/attacks.gen.ts), at 90%
// of its damage, and takes double damage (half the hero's health). A unit on
// the mob AI, like Chaos Knight's phantasms: it follows Dark Seer when no
// enemy is near. Tab doesn't take one over (see controllable below).
import { dotaOnly, hasDotaFx } from '../../core/dotafx'
import { declare } from '../../core/effects'
import { lookOnPawn } from '../../core/look'
import { dotaModels } from '../../core/models.gen'
import type { PuppetOptions } from '../../core/puppet'
import type { UnitKind } from '../../mobs/ai'
import { dotaAttacks } from '../attacks.gen'
import { vitals } from '../common'

/** outgoing is a replica's share of the hero's damage (Dota's top level: 90%). */
const outgoing = 0.9
/** taken: a replica takes 200% damage, so it has half the hero's health. */
const taken = 2
/** tint is Dota's purple replica shimmer (0xRRGGBBAA). */
const tint = 0xc8a0ffff
const fallbackFly = declare('particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
/** shimmer is the ghostly purple body Dota gives Dark Seer's replicas. */
const shimmer = dotaOnly('particles/units/heroes/hero_dark_seer/dark_seer_normal_punch_replica_bodyfx.vpcf')

/** kinds are the replica kinds built so far, by model (one per hero copied). */
const kinds = new Map<string, UnitKind>()

/** dotaNameOf finds the catalogue name and hero of a compiled model path. */
function dotaNameOf(resource: string): { name: string; hero: string } | undefined {
  for (const [name, m] of Object.entries(dotaModels)) {
    if (m.resource === resource) return { name, hero: m.hero }
  }
  return undefined
}

/**
 * replicaOf is the unit kind that copies the hero with this pawn, or
 * undefined when it wears no Dota model (a stock Deadlock hero).
 */
export function replicaOf(entity: number): UnitKind | undefined {
  const look = lookOnPawn(entity)
  if (!look) return undefined
  const o = look.options
  const known = dotaNameOf(o.model)
  const health = Math.round(Math.min(2000, Math.max(300, (vitals(entity)?.max ?? 1000) / taken)))
  const key = `${o.model}:${health}`
  const had = kinds.get(key)
  if (had) return had
  const data = known ? (dotaAttacks[known.name] ?? dotaAttacks[known.hero]) : undefined
  const model = known ? (dotaModels[known.name as keyof typeof dotaModels] as { attack?: string; attacks?: readonly string[] }) : undefined
  const puppet: PuppetOptions = {
    model: o.model,
    scale: o.scale,
    yaw: o.yaw,
    idle: o.idle,
    run: o.run,
    attack: model?.attacks?.[0] ?? model?.attack,
    death: o.death,
    color: tint,
  }
  const melee = data?.melee ?? true
  const kind: UnitKind = {
    id: `replica_${known?.name ?? 'hero'}`,
    className: 'npc_trooper',
    unit: 'trooper_normal',
    health,
    speed: 330,
    range: melee ? 150 : Math.min(600, Math.max(300, data?.range ?? 450)),
    damage: Math.round((data?.damage ?? 50) * outgoing),
    interval: Math.max(0.8, (data?.rate ?? 1.7) * 0.7),
    aggro: 1800,
    scripted: true,
    windup: Math.min(0.4, data?.point ?? 0.35),
    chest: 60,
    ...(melee
      ? {}
      : { projectile: { fly: data?.projectile && hasDotaFx(data.projectile) ? data.projectile : fallbackFly, speed: data?.projectileSpeed ?? 900 } }),
    ...(shimmer ? { bodyFx: shimmer } : {}),
    look: puppet,
    followsOwner: 400,
    // Not controllable: Tab swaps places with a copy (core/control.ts), which reads as
    // control only when the copy looks like the hero; a replica looks like its enemy.
    controllable: false,
  }
  kinds.set(key, kind)
  return kind
}
