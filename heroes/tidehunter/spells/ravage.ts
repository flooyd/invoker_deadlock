// Ravage: Tidehunter slams the ground and tentacles burst out of it in a
// ring that races outward to 1250. Each enemy the ring reaches is flung into
// the air by a tentacle, takes 455 and stays stunned 2.4 s in all.
//
// Dota's top level: 1250 radius, the ring 725 a second (1.7 s to its edge),
// 455 damage, 2.4 s stun, 0.3 s cast point, 140 s cooldown (90 here). The
// look is Dota's: tidehunter_spell_ravage at his feet draws five rings of
// tentacles (the tidehuntertentacle model) at CP1-5's radii, 0.35 s apart,
// which is the 725 a second the server's ring runs at; and tidehunter_spell_ravage_hit wraps each unit hit, with
// Ability.Ravage and Hero_Tidehunter.RavageDamage. The server runs the same
// ring for the hits. Pushes and lifts move the mod's mobs only (status-effects):
// a hero hit is held by the stun where it stands.
import { after } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf } from '../../../core/dotafx'
import { addTicker, sound, soundAtPoint } from '../../../core/effects'
import { lift, stun } from '../../../core/status'
import { findTarget, inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const radius = 1250
const speed = 725
const castPoint = 0.3
const damage = 455
const stunSeconds = 2.4
/** air is how long a mob hangs in the air before it lands (Dota tosses them about half a second). */
const air = 0.5
const ravageFx = dotaFx('particles/units/heroes/hero_tidehunter/tidehunter_spell_ravage.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const hitFx = dotaOnly('particles/units/heroes/hero_tidehunter/tidehunter_spell_ravage_hit.vpcf')
const SOUND = {
  cast: dotaSound('Ability.Ravage', 'Damage.Send.Crit', 'ult'),
  hit: dotaSound('Hero_Tidehunter.RavageDamage', 'Damage.Send.Crit'),
}

export const ravage: SimpleSpell = {
  id: 'ravage',
  name: 'Ravage',
  short: `Tentacles burst out in a ring to ${radius}u: each enemy is flung up, takes ${damage} and is stunned ${stunSeconds}s.`,
  cooldown: 90,
  color: '#2f8f6f',
  icon: dotaIcon('tidehunter_ravage'),
  anim: 'ravage_anim',
  animSeconds: 0.97,
  cast(ctx) {
    const { player, team } = ctx
    const center = ctx.pawn.position
    after(castPoint, () => {
      // Five rings of tentacles (CP1-5: x the ring's radius, y its thickness / 24), each starting 0.35 s after the last.
      const rings: Record<number, { x: number; y: number; z: number }> = {}
      for (let i = 1; i <= 5; i++) rings[i] = { x: (radius * i) / 5, y: 1, z: 0 }
      play(ravageFx, center, { points: rings, seconds: radius / speed + 2.5 })
      soundAtPoint(center, SOUND.cast, 4)
      const hit = new Set<number>()
      let t0: number | undefined
      addTicker((now) => {
        t0 ??= now
        const reach = Math.min(radius, (now - t0) * speed)
        for (const t of inRadius(team, center, reach)) {
          if (hit.has(t.entity)) continue
          hit.add(t.entity)
          playIf(hitFx, t.position, { parent: t.entity, seconds: 2 })
          sound(t.entity, SOUND.hit)
          stun(t.entity, stunSeconds)
          lift(t.entity, air)
          after(air, () => {
            if (findTarget(team, t.entity)) hurt(player, t.entity, damage, 'Ravage')
          })
        }
        return reach < radius
      })
    })
    return true
  },
}
