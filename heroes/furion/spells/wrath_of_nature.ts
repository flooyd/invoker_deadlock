// Wrath of Nature: a bolt of nature leaps from the enemy nearest the
// crosshair to the next and the next, up to 12 of them, hitting harder with
// each jump. Range is huge, as in Dota (it reaches across the map). Dota's
// top level: 16 targets, 180 damage +10% a jump, 0.15 s a jump, 85 s cooldown.
import { after } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { enemiesOf, type Target } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import { chest } from '../../common'
import type { SimpleSpell } from '../../simple'

const firstRange = 6000
const jumpRange = 1400
const jumps = 16
const damage = 180
/** growth is the damage added per jump (Dota: 10%). */
const growth = 0.1
const jumpSeconds = 0.15
const bolt = dotaFx('particles/units/heroes/hero_furion/furion_wrath_of_nature.vpcf', 'particles/abilities/gigawatt/gigawatt_storm_cloud_ground_bolt_endcap.vpcf')
const impact = dotaFx('particles/units/heroes/hero_furion/furion_wrath_of_nature_impact.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const castFx = dotaFx('particles/units/heroes/hero_furion/furion_wrath_of_nature_cast.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf')

function nearest(team: number, at: { x: number; y: number; z: number }, range: number, skip: Set<number>): Target | undefined {
  let best: Target | undefined
  let bestD = range
  for (const t of enemiesOf(team)) {
    if (skip.has(t.entity)) continue
    const d = Math.hypot(t.position.x - at.x, t.position.y - at.y, (t.position.z - at.z) * 0.5)
    if (d < bestD) {
      best = t
      bestD = d
    }
  }
  return best
}

export const wrathOfNature: SimpleSpell = {
  id: 'wrath_of_nature',
  name: 'Wrath of Nature',
  short: `Bounces between up to ${jumps} enemies from the crosshair, ${damage}+ dmg, growing each jump.`,
  cooldown: 85,
  color: '#3fae5a',
  icon: dotaIcon('furion_wrath_of_nature'),
  anim: 'cast_wrath_of_nature',
  animSeconds: 1,
  cast(ctx) {
    const aimPoint = ctx.aim(firstRange).point
    const hit = new Set<number>()
    const first = nearest(ctx.team, aimPoint, firstRange, hit)
    if (!first) return 'No enemy for Wrath of Nature'
    const model = ctx.hero.look?.modelEntity
    play(castFx, ctx.pawn.position, { parent: ctx.pawn.entity, ...(model !== undefined ? { follow: { 1: model } } : {}), seconds: 1.5 })
    sound(ctx.pawn.entity, dotaSound('Hero_Furion.WrathOfNature_Cast', 'Gigawatt.PowerSurge.ChainMod.Proc', 'ult'))
    const { player, team } = ctx
    // The bolt comes down from above the first target, then leaps on.
    let from = { ...first.position, z: first.position.z + 600 }
    const step = (target: Target, n: number) => {
      hit.add(target.entity)
      const to = chest(target)
      play(bolt, from, { points: { 1: to }, seconds: 1.2 })
      play(impact, to, { follow: { 1: target.entity }, seconds: 1.5 })
      sound(target.entity, dotaSound('Hero_Furion.WrathOfNature_Damage', 'Gigawatt.PowerSurge.ChainMod.Victim.Impact'))
      hurt(player, target.entity, damage * (1 + growth * n), 'Wrath of Nature')
      from = to
      if (n + 1 >= jumps) return
      after(jumpSeconds, () => {
        const next = nearest(team, to, jumpRange, hit)
        if (next) step(next, n + 1)
      })
    }
    step(first, 0)
    return true
  },
}
