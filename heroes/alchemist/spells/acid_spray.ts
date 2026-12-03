// Acid Spray: Alchemist sprays acid over a wide circle at the crosshair for
// 15 s. Enemies in it burn for 40 a second, and his blows on them land 15%
// harder (Dota's armour cut).
//
// Dota's top level: 900 range, 500 radius, 15 s, 40 a second, -6 armour
// (about 15% more physical damage taken; here his attacks only), 21 s
// cooldown (16 here). The look is Dota's alchemist_acid_spray on the ground
// (CP1.x the radius), alchemist_acid_spray_cast from his hands, and
// alchemist_acid_spray_debuff on those inside, with AcidSpray and
// AcidSpray.Damage.
import type { Vector } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, Marks, play, playIf } from '../../../core/dotafx'
import { addTicker, sound, soundAtPoint } from '../../../core/effects'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { groundPoint } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const range = 900
const radius = 500
const seconds = 15
const perSecond = 40
const amp = 1.15
const pool = dotaFx('particles/units/heroes/hero_alchemist/alchemist_acid_spray.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const castFx = dotaOnly('particles/units/heroes/hero_alchemist/alchemist_acid_spray_cast.vpcf')
const burning = new Marks(dotaOnly('particles/units/heroes/hero_alchemist/alchemist_acid_spray_debuff.vpcf'), 0)
const SOUND = {
  cast: dotaSound('Hero_Alchemist.AcidSpray', 'Abrams.Melee.Swing'),
  hurt: dotaSound('Hero_Alchemist.AcidSpray.Damage', ''),
}

/** pools are the live sprays (any Alchemist's), for the attack bonus. */
const pools: { at: Vector; until: number }[] = []

const inPool = (p: Vector, t: number) => pools.some((s) => t < s.until && Math.hypot(p.x - s.at.x, p.y - s.at.y) <= radius)

export const acidSpray: SimpleSpell = {
  id: 'acid_spray',
  name: 'Acid Spray',
  short: `Acid in ${radius}u at the crosshair for ${seconds}s: ${perSecond}/s, and your hits land ${Math.round((amp - 1) * 100)}% harder inside.`,
  cooldown: 16,
  color: '#7cfc00',
  icon: dotaIcon('alchemist_acid_spray'),
  anim: 'ability1_anim',
  animSeconds: 0.4,
  cast(ctx) {
    const at = groundPoint(ctx, range)
    play(pool, at, { points: { 1: { x: radius, y: radius, z: radius } }, seconds })
    playIf(castFx, ctx.pawn.position, { points: { 1: at }, seconds: 1 })
    sound(ctx.pawn.entity, SOUND.cast)
    soundAtPoint(at, SOUND.hurt, 2)
    const until = ctx.now + seconds
    const spray = { at, until }
    pools.push(spray)
    const { player, team } = ctx
    let next = ctx.now + 0.5
    addTicker((t) => {
      if (t >= until) {
        pools.splice(pools.indexOf(spray), 1)
        return false
      }
      if (t < next) return true
      next += 0.5
      for (const u of inRadius(team, at, radius)) {
        hurt(player, u.entity, perSecond / 2, 'Acid Spray')
        burning.mark(u.entity, u.position, t + 0.7)
      }
      burning.sweep(t)
      return true
    })
    return true
  },
  modifyAttack(amount, target, ctx) {
    return inPool(target.position, ctx.now) ? amount * amp : amount
  },
}
