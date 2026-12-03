// Geomagnetic Grip: Earth Spirit pulls the Stone Remnant under his crosshair
// back to himself. Every enemy it passes takes damage and is silenced, as in
// Dota. (Dota can also pull an ally; there are none to pull here.)
import { dotaSound } from '../../../core/dotasound'
import { aim } from '../../../core/aim'
import { dotaFx, play } from '../../../core/dotafx'
import { addTicker, sound } from '../../../core/effects'
import { silence } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'
import { aimedRemnant, slide } from '../remnants'

const range = 1300
const speed = 900
const damage = 300
const silenceSeconds = 3.5
const hitRadius = 180
/** arrive is how close to Earth Spirit the stone stops. */
const arrive = 130
const casterFx = dotaFx('particles/units/heroes/hero_earth_spirit/espirit_geomagentic_grip_caster.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf')
const gripFx = dotaFx('particles/units/heroes/hero_earth_spirit/espirit_geomagentic_grip_target.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf')
const silenceFx = dotaFx('particles/units/heroes/hero_earth_spirit/espirit_bouldersmash_silence.vpcf', 'particles/generic/generic_slow_debuff.vpcf')

export const geomagneticGrip: SimpleSpell = {
  id: 'geomagnetic_grip',
  name: 'Geomagnetic Grip',
  short: `Pull the Stone Remnant you aim at back to you: ${damage} and a ${silenceSeconds}s silence to all it passes.`,
  cooldown: 13,
  color: '#e0c060',
  icon: dotaIcon('earth_spirit_geomagnetic_grip'),
  anim: 'ability_03_geogrip',
  animSeconds: 0.6,
  cast(ctx) {
    const a = aim(ctx.pawn, 1)
    const stone = aimedRemnant(ctx.hero, a.origin, a.dir, ctx.pawn.position, range, 160)
    if (!stone) return 'Aim at a Stone Remnant to pull it (call one with V)'
    const { player, team } = ctx
    stone.moving = true
    play(casterFx, ctx.pawn.position, { parent: ctx.pawn.entity, seconds: 1.5 })
    const grip = play(gripFx, stone.at, { parent: stone.puppet.entity, points: { 2: { x: 4, y: 0, z: 0 } } })
    sound(ctx.pawn.entity, dotaSound('Hero_EarthSpirit.GeomagneticGrip.Cast', 'Lash.Grapple.Cast'))
    sound(stone.puppet.entity, dotaSound('Hero_EarthSpirit.GeomagneticGrip.Target', ''))
    const hit = new Set<number>()
    let left = 4 // seconds at most, in case the caster runs off
    addTicker((_now, dt) => {
      left -= dt
      const pawn = player.pawn()
      const done = () => {
        stone.moving = false
        grip.remove()
        return false
      }
      if (!pawn || pawn.health <= 0 || left <= 0) return done()
      // Enemies the stone touches, from where it starts (one standing at it
      // when the pull begins is hit too) to where it stops.
      for (const t of inRadius(team, stone.at, hitRadius)) {
        if (hit.has(t.entity)) continue
        hit.add(t.entity)
        hurt(player, t.entity, damage, 'Geomagnetic Grip')
        silence(t.entity, silenceSeconds)
        play(silenceFx, t.position, { parent: t.entity, seconds: silenceSeconds })
        sound(t.entity, dotaSound('Hero_EarthSpirit.GeomagneticGrip.Damage', 'Mods.Tech.Silence.Wave.Hit'))
      }
      const d = Math.hypot(pawn.position.x - stone.at.x, pawn.position.y - stone.at.y)
      if (d <= arrive) return done()
      return slide(stone, pawn.position, Math.min(speed * dt, d - arrive)) ? true : done()
    })
    return true
  },
}
