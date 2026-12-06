// Light Strike Array: Lina marks a circle on the ground at the crosshair; half
// a second later a column of fire erupts there, and every enemy inside takes
// 215 and is stunned for 2.4 s.
//
// Dota's top level: 700 range, 250 radius, 0.5 s delay, 215 damage, 2.4 s
// stun, 7 s cooldown; the same here. The look is Dota's:
// lina_spell_light_strike_array_ray_team marks the circle while it charges
// (Dota shows it to her team only; here everyone sees it), then
// lina_spell_light_strike_array erupts (CP1 = radius, 1, 1 on both), with
// Ability.PreLightStrikeArray and Ability.LightStrikeArray.
// A hit adds a Fiery Soul stack.
import { after } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf } from '../../../core/dotafx'
import { soundAtPoint } from '../../../core/effects'
import { stun } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import { groundPoint } from '../../common'
import type { SimpleSpell } from '../../simple'
import { stoke } from './fiery_soul'

const range = 700
const radius = 250
const delay = 0.5
const damage = 215
const stunSeconds = 2.4
const warning = dotaOnly('particles/units/heroes/hero_lina/lina_spell_light_strike_array_ray_team.vpcf')
const eruption = dotaFx('particles/units/heroes/hero_lina/lina_spell_light_strike_array.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const SOUND = {
  charge: dotaSound('Ability.PreLightStrikeArray', 'Inferno.FireBomb.Cast'),
  erupt: dotaSound('Ability.LightStrikeArray', 'Inferno.FireBomb.Explode'),
}

export const lightStrikeArray: SimpleSpell = {
  id: 'light_strike_array',
  name: 'Light Strike Array',
  short: `After ${delay}s, fire erupts in ${radius}u at the crosshair: ${damage} dmg and a ${stunSeconds}s stun.`,
  cooldown: 7,
  color: '#ffc23a',
  icon: dotaIcon('lina_light_strike_array'),
  anim: 'light_strike_array_rhand_anim',
  animSeconds: 0.7,
  cast(ctx) {
    const at = groundPoint(ctx, range)
    const size = { x: radius, y: 1, z: 1 }
    playIf(warning, at, { points: { 1: size }, seconds: delay + 0.3 })
    soundAtPoint(at, SOUND.charge, 2)
    const { player, team, hero } = ctx
    after(delay, () => {
      play(eruption, at, { points: { 1: size }, seconds: 3 })
      soundAtPoint(at, SOUND.erupt, 3)
      const caught = inRadius(team, at, radius)
      if (caught.length) stoke(hero)
      for (const t of caught) {
        hurt(player, t.entity, damage, 'Light Strike Array')
        stun(t.entity, stunSeconds)
      }
    })
    return true
  },
}
