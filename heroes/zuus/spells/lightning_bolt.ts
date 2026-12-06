// Lightning Bolt: a bolt from the sky onto the enemy under the crosshair: 380
// damage and a 0.35 s mini-stun, plus Static Field. Aimed at the ground, it
// strikes the enemy hero nearest that spot within 325, or the bare ground.
//
// Dota's top level: unit or point target, 850 range, 0.3 s cast point, 380
// damage, 0.35 s mini-stun, 325 search radius on a ground cast, 6 s cooldown
// (the same here). Its vision and True Sight have no meaning in Deadlock. The
// look is Dota's zuus_lightning_bolt, a rope from CP0 (the unit's chest) up
// to CP1 (the sky above it), with LightningBolt.Cast on Zeus and LightningBolt
// where it lands.
import { after, type Vector } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound, soundAtPoint } from '../../../core/effects'
import { flatDistance } from '../../../core/math'
import { stun } from '../../../core/status'
import { findTarget, inRadius, type Target } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { chest, groundPoint, pickTarget } from '../../common'
import type { SimpleSpell } from '../../simple'
import { zap } from '../static_field'

const range = 850
const damage = 380
const stunSeconds = 0.35
const search = 325
const castPoint = 0.3
/** sky is how far above the unit the bolt starts (Dota draws it from z 2000). */
const sky = 1500
const bolt = dotaFx('particles/units/heroes/hero_zuus/zuus_lightning_bolt.vpcf', 'particles/abilities/gigawatt/gigawatt_storm_cloud_ground_bolt_endcap.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Zuus.LightningBolt.Cast', 'Gigawatt.StormCloud.Bolt.Cast'),
  strike: dotaSound('Hero_Zuus.LightningBolt', 'Gigawatt.StormCloud.Bolt.Detonate'),
}

/** strikeFromSky draws a Zeus bolt from the sky onto a point (Lightning Bolt, Thundergod's Wrath). */
export function strikeFromSky(resource: string, at: Vector): void {
  play(resource, { ...at, z: at.z + 50 }, { points: { 1: { ...at, z: at.z + sky } }, seconds: 2 })
}

export const lightningBolt: SimpleSpell = {
  id: 'lightning_bolt',
  name: 'Lightning Bolt',
  short: `A bolt on the enemy at the crosshair (${range}u): ${damage} dmg and a ${stunSeconds}s stun. On the ground: the hero nearest within ${search}u.`,
  cooldown: 6,
  color: '#c78bff',
  icon: dotaIcon('zuus_lightning_bolt'),
  anim: 'zuus_cast2',
  animSeconds: 0.6,
  cast(ctx) {
    let target: Target | undefined = pickTarget(ctx, range, 8)
    const spot = target?.position ?? groundPoint(ctx, range)
    if (!target) {
      let best = Infinity
      for (const t of inRadius(ctx.team, spot, search)) {
        const d = flatDistance(t.position, spot)
        if (t.kind === 'hero' && d < best) {
          best = d
          target = t
        }
      }
    }
    sound(ctx.pawn.entity, SOUND.cast)
    const { player, team } = ctx
    after(castPoint, () => {
      const hit = target ? findTarget(team, target.entity) : undefined
      const at = hit?.position ?? spot
      strikeFromSky(bolt, at)
      soundAtPoint(chest({ position: at }), SOUND.strike, 3)
      if (!hit) return
      zap(player, hit, damage, 'Lightning Bolt')
      stun(hit.entity, stunSeconds)
    })
    return true
  },
}
