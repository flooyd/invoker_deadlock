// Blood Rite: Bloodseeker baptizes a circle at the crosshair in blood. 2.6 s
// later the ritual completes: every enemy still inside takes 265 damage and
// is silenced for 6 s.
//
// Dota's top level: 1500 range, 600 radius, 2.6 s delay, 265 damage, 6 s
// silence, 12 s cooldown (12 here). Bloodrage amplifies the damage. The
// look is Dota's bloodseeker_bloodritual_ring (CP1.x the radius) while it
// gathers, bloodseeker_bloodritual_explode as it completes and
// bloodseeker_silenced over the silenced, with BloodRite.Cast, bloodRite and
// bloodRite.silence.
import { after } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, Marks, play, playIf } from '../../../core/dotafx'
import { sound, soundAtPoint } from '../../../core/effects'
import { silence } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { now } from '../../../core/clock'
import { dotaIcon } from '../../../hud/icons'
import { groundPoint } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'
import { bloodAmp } from './bloodrage'

const range = 1500
const radius = 600
const delay = 2.6
const damage = 265
const silenceSeconds = 6
const ring = dotaFx('particles/units/heroes/hero_bloodseeker/bloodseeker_bloodritual_ring.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const burst = dotaOnly('particles/units/heroes/hero_bloodseeker/bloodseeker_bloodritual_explode.vpcf')
const silenced = new Marks(dotaOnly('particles/units/heroes/hero_bloodseeker/bloodseeker_silenced.vpcf'), 110)
const SOUND = {
  cast: dotaSound('Hero_Bloodseeker.BloodRite.Cast', 'Abrams.Melee.Swing'),
  rite: dotaSound('hero_bloodseeker.bloodRite', 'Damage.Send.Crit'),
  silence: dotaSound('hero_bloodseeker.bloodRite.silence', ''),
}

export const bloodRite: SimpleSpell = {
  id: 'blood_rite',
  name: 'Blood Rite',
  short: `A ${radius}u blood circle at the crosshair: after ${delay}s everyone inside takes ${damage} and is silenced ${silenceSeconds}s.`,
  cooldown: 12,
  color: '#8b0000',
  icon: dotaIcon('bloodseeker_blood_bath'),
  anim: 'cast2_bloodbath_anim',
  animSeconds: 0.5,
  cast(ctx) {
    const point = groundPoint(ctx, range)
    const { player, team, hero } = ctx
    play(ring, point, { points: { 1: { x: radius, y: 0, z: 0 }, 3: point }, seconds: delay + 0.3 })
    sound(ctx.pawn.entity, SOUND.cast)
    soundAtPoint(point, SOUND.rite, delay + 1)
    after(delay, () => {
      playIf(burst, point, { points: { 1: { x: radius, y: 0, z: 0 }, 3: point }, seconds: 2 })
      const t = now()
      const amp = bloodAmp(hero, t)
      for (const v of inRadius(team, point, radius)) {
        hurt(player, v.entity, damage * amp, 'Blood Rite')
        silence(v.entity, silenceSeconds)
        silenced.mark(v.entity, v.position, t + silenceSeconds)
        sound(v.entity, SOUND.silence)
      }
    })
    return true
  },
  frame(ctx) {
    silenced.sweep(ctx.now)
  },
}
