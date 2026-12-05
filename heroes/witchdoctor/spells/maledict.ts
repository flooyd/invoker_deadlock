// Maledict: Witch Doctor curses every enemy in a small area at the
// crosshair. For 12 s each takes 30 a second, and every 4 s a burst of 40% of
// the health it has lost since the curse began.
//
// Dota's top level: 600 range, 200 radius (230 here), 12 s, 30 a second,
// 40 per 100 health lost every 4 s (3 bursts), 18 s cooldown (14 here). The look is Dota's
// witchdoctor_maledict_aoe where it lands (CP1.x the radius),
// witchdoctor_maledict_dot on each cursed unit and witchdoctor_maledict at
// each burst, with Maledict_Cast and Maledict_Tick.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, Marks, play, playIf } from '../../../core/dotafx'
import { addTicker, sound } from '../../../core/effects'
import { findTarget, inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { groundPoint, vitals } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const range = 600
const radius = 230
const seconds = 12
const perSecond = 30
const every = 4
const share = 0.4
const area = dotaFx('particles/units/heroes/hero_witchdoctor/witchdoctor_maledict_aoe.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const cursed = new Marks(dotaOnly('particles/units/heroes/hero_witchdoctor/witchdoctor_maledict_dot.vpcf'), 0)
const burstFx = dotaOnly('particles/units/heroes/hero_witchdoctor/witchdoctor_maledict.vpcf')
const SOUND = {
  cast: dotaSound('Hero_WitchDoctor.Maledict_Cast', 'Abrams.Melee.Swing'),
  tick: dotaSound('Hero_WitchDoctor.Maledict_Tick', 'Damage.Send.Crit'),
}

export const maledict: SimpleSpell = {
  id: 'maledict',
  name: 'Maledict',
  short: `Curse enemies within ${radius}u of the crosshair for ${seconds}s: ${perSecond}/s, and every ${every}s ${share * 100}% of the health they've lost since.`,
  cooldown: 14,
  color: '#7a4ab0',
  icon: dotaIcon('witch_doctor_maledict'),
  anim: 'maledict_anim',
  animSeconds: 0.5,
  cast(ctx) {
    const at = groundPoint(ctx, range)
    play(area, at, { points: { 1: { x: radius, y: radius, z: radius } }, seconds: 2 })
    sound(ctx.pawn.entity, SOUND.cast)
    const { player, team } = ctx
    const until = ctx.now + seconds
    for (const t of inRadius(team, at, radius)) {
      const start = vitals(t.entity)?.health ?? 0
      cursed.mark(t.entity, t.position, until)
      let nextTick = ctx.now + 0.5
      let nextBurst = ctx.now + every
      addTicker((now) => {
        const u = findTarget(team, t.entity)
        if (!u) {
          // Died or left: the curse (and its look) ends with it.
          cursed.drop(t.entity)
          return false
        }
        // Every tick and burst due by the end lands, even across a hitch; then it ends.
        while (now >= nextTick && nextTick <= until + 0.01) {
          nextTick += 0.5
          hurt(player, u.entity, perSecond / 2, 'Maledict')
        }
        if (now >= nextBurst && nextBurst <= until + 0.01) {
          nextBurst += every
          const lost = Math.max(0, start - (vitals(u.entity)?.health ?? start))
          playIf(burstFx, u.position, { parent: u.entity, points: { 1: u.position }, seconds: 1.5 })
          sound(u.entity, SOUND.tick)
          if (lost > 0) hurt(player, u.entity, lost * share, 'Maledict burst')
        }
        return now < until
      })
    }
    return true
  },
}
