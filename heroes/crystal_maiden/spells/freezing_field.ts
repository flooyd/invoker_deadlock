// Freezing Field: Crystal Maiden channels a blizzard around herself. Ice
// explodes at random spots near her several times a second, and every enemy
// in the field is slowed. Casting anything else, or dying, ends it. Dota's
// top level: 10 s, 810 radius, a 320-wide blast every 0.1 s between 195 and
// 785 out, 250 each, 40% slow, 90 s cooldown. The wind (12.3 s long) stops
// with the channel; every other blast plays freezingField.explosion.
import { dotaSound, loopSound } from '../../../core/dotasound'
import { groundAt } from '../../../core/aim'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { soundAtPoint } from '../../../core/effects'
import { add } from '../../../core/math'
import { slow } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const seconds = 10
const radius = 810
const blast = 320
const damage = 250
const every = 0.1
const minRing = 195
const maxRing = 785
const boom = dotaSound('hero_Crystal.freezingField.explosion', '')
const slowFactor = 0.6
const caster = dotaFx('particles/units/heroes/hero_crystalmaiden/maiden_freezing_field_caster.vpcf', 'particles/abilities/kelvin/kelvin_ice_grenade_slow.vpcf')
const snow = dotaFx('particles/units/heroes/hero_crystalmaiden/maiden_freezing_field_snow.vpcf', 'particles/abilities/architect/architect_emp_aura_aoe.vpcf')
const explode = dotaFx('particles/units/heroes/hero_crystalmaiden/maiden_freezing_field_explosion.vpcf', 'particles/abilities/kelvin/kelvin_ice_grenade_explode_v2.vpcf')

export const freezingField: SimpleSpell = {
  id: 'freezing_field',
  name: 'Freezing Field',
  short: `Channel ${seconds}s: ice explodes around you (${damage} each in ${blast}u), slowing all in ${radius}u.`,
  cooldown: 90,
  color: '#e0f4ff',
  icon: dotaIcon('crystal_maiden_freezing_field'),
  cast(ctx) {
    const { player, team } = ctx
    let shown: Played[] = [
      play(caster, ctx.pawn.position, { parent: ctx.pawn.entity }),
      play(snow, ctx.pawn.position, { parent: ctx.pawn.entity, points: { 1: { x: radius, y: radius, z: radius } } }),
    ]
    const quiet = loopSound(ctx.pawn.entity, dotaSound('hero_Crystal.freezingField.wind', 'Kelvin.IceBeam.Start', 'ult'))
    let next = ctx.now
    let quadrant = 0
    ctx.hero.channel({
      id: 'freezing_field',
      seconds,
      anim: 'freezing_field_anim_10s',
      tick(c) {
        const center = c.pawn.position
        for (const t of inRadius(team, center, radius)) slow(t.entity, 0.4, slowFactor)
        while (c.now >= next) {
          next += every
          // Walk the quadrants so blasts spread evenly around her.
          const a = (quadrant++ % 4) * (Math.PI / 2) + Math.random() * (Math.PI / 2)
          const d = minRing + Math.random() * (maxRing - minRing)
          const at = groundAt(add(center, { x: Math.cos(a) * d, y: Math.sin(a) * d, z: 0 }))
          play(explode, at, { points: { 1: at }, seconds: 1.5 })
          if (quadrant % 2 === 0) soundAtPoint(at, boom, 2)
          for (const t of inRadius(team, at, blast)) hurt(player, t.entity, damage, 'Freezing Field')
        }
      },
      end() {
        for (const p of shown) p.remove()
        shown = []
        quiet()
      },
    })
    return true
  },
}
