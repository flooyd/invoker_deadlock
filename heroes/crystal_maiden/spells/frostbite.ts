// Frostbite: ice encases the enemy under the crosshair. It can't move (or
// attack, for mobs) and takes damage while it lasts. Dota's top level: 600
// range, 3 s, 100 damage a second in 0.25 s ticks, 6 s cooldown. Its sound
// (5 s long) stops when the ice does.
import { dotaSound, loopSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { addTicker } from '../../../core/effects'
import { disarm, root } from '../../../core/status'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import { handOf, pickTarget } from '../../common'
import type { SimpleSpell } from '../../simple'

const range = 600
const seconds = 3
const total = 300
const tick = 0.25
const beam = dotaFx('particles/units/heroes/hero_crystalmaiden/maiden_frostbite.vpcf', 'particles/abilities/kelvin/ice_beam_dmg.vpcf')
const encased = dotaFx('particles/units/heroes/hero_crystalmaiden/maiden_frostbite_buff.vpcf', 'particles/abilities/kelvin/kelvin_ice_grenade_slow.vpcf')

export const frostbite: SimpleSpell = {
  id: 'frostbite',
  name: 'Frostbite',
  short: `Roots the enemy under the crosshair for ${seconds}s, ${total} dmg over the time.`,
  cooldown: 6,
  color: '#bfe8ff',
  icon: dotaIcon('crystal_maiden_frostbite'),
  anim: 'frostbite_anim',
  animSeconds: 0.5,
  cast(ctx) {
    const target = pickTarget(ctx, range, 8)
    if (!target) return 'No enemy to Frostbite'
    play(beam, handOf(ctx), { follow: { 1: target.entity }, seconds: 1 })
    const shell = play(encased, target.position, { parent: target.entity })
    const quiet = loopSound(target.entity, dotaSound('hero_Crystal.frostbite', 'Kelvin.IceDome.Cast'))
    root(target.entity, seconds)
    if (target.kind !== 'hero') disarm(target.entity, seconds)
    const { player, team } = ctx
    let left = seconds
    let next = 0
    addTicker((_now, dt) => {
      left -= dt
      next -= dt
      const t = findTarget(team, target.entity)
      if (!t || left <= 0) {
        shell.remove()
        quiet()
        return false
      }
      if (next <= 0) {
        next += tick
        hurt(player, t.entity, (total * tick) / seconds, 'Frostbite')
      }
      return true
    })
    return true
  },
}
