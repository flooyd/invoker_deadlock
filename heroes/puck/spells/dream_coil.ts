// Dream Coil: a coil of dream magic latches onto every enemy near the
// crosshair, damaging and briefly stunning them. For the next few seconds,
// any of them that strays too far snaps the tether: a big hit and a long stun.
// Dota's top level: 375 radius, 325 and a 0.5 s stun on latching, 6 s, 600
// to snap for 400 and a 2.5 s stun, 70 s cooldown.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { addTicker, sound } from '../../../core/effects'
import { stun } from '../../../core/status'
import { findTarget, inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import { chest, groundPoint } from '../../common'
import type { SimpleSpell } from '../../simple'

const range = 750
const radius = 375
const breakDistance = 600
const seconds = 6
const latchDamage = 325
const latchStun = 0.5
const snapDamage = 400
const snapStun = 2.5
const coil = dotaFx('particles/units/heroes/hero_puck/puck_dreamcoil.vpcf', 'particles/abilities/architect/architect_emp_aura_aoe.vpcf')
const tether = dotaFx('particles/units/heroes/hero_puck/puck_dreamcoil_tether.vpcf', 'particles/abilities/kelvin/ice_beam_dmg.vpcf')
const snap = dotaFx('particles/units/heroes/hero_puck/puck_dreamcoil_tether_break.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')

export const dreamCoil: SimpleSpell = {
  id: 'dream_coil',
  name: 'Dream Coil',
  short: `Latches enemies in ${radius}u for ${seconds}s; strays past ${breakDistance}u: ${snapDamage} dmg + ${snapStun}s stun.`,
  cooldown: 70,
  color: '#8f6bff',
  icon: dotaIcon('puck_dream_coil'),
  anim: 'cast5_coil_anim',
  animSeconds: 0.6,
  cast(ctx) {
    const center = groundPoint(ctx, range)
    const caught = inRadius(ctx.team, center, radius)
    const ring = play(coil, center, { seconds })
    sound(ctx.pawn.entity, dotaSound('Hero_Puck.Dream_Coil', 'Ghost.Malice.Cast', 'ult'))
    const tethers = new Map<number, Played>()
    const coilTop = { ...center, z: center.z + 60 }
    for (const t of caught) {
      hurt(ctx.player, t.entity, latchDamage, 'Dream Coil')
      stun(t.entity, latchStun)
      tethers.set(t.entity, play(tether, coilTop, { follow: { 1: t.entity, 2: t.entity } }))
    }
    const { player, team } = ctx
    const until = ctx.now + seconds
    addTicker((now) => {
      for (const [entity, line] of tethers) {
        const t = findTarget(team, entity)
        if (!t) {
          line.remove()
          tethers.delete(entity)
          continue
        }
        if (Math.hypot(t.position.x - center.x, t.position.y - center.y) > breakDistance) {
          line.remove()
          tethers.delete(entity)
          play(snap, chest(t), { points: { 2: coilTop }, seconds: 1.5 })
          sound(entity, dotaSound('Hero_Puck.Dream_Coil_Snap', 'Ghost.Malice.Impact'))
          hurt(player, entity, snapDamage, 'Dream Coil snap')
          stun(entity, snapStun)
        }
      }
      if (now < until && tethers.size > 0) return true
      for (const line of tethers.values()) line.remove()
      ring.remove()
      return false
    })
    return true
  },
}
