// Magnetize: Earth Spirit magnetizes the enemies around him; they take damage
// every second for 6 s (Dota: 120 a second, 1 s ticks), and Magnetize.End
// plays as it leaves them. A magnetized enemy near a Stone Remnant makes it
// explode, which renews Magnetize on every magnetized enemy around the stone.
// With more stones it can go on, as in Dota.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { addTicker, sound } from '../../../core/effects'
import { findTarget, inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell } from '../../simple'
import { breakRemnant, remnantsOf } from '../remnants'

const radius = 350
const perSecond = 120
const seconds = 6
/** trigger is how close a magnetized enemy sets a stone off; refresh how far its blast renews Magnetize. */
const trigger = 400
const refresh = 600
const endSound = dotaSound('Hero_EarthSpirit.Magnetize.End', '')
const pulseFx = dotaFx('particles/units/heroes/hero_earth_spirit/espirit_magnetize_pulse.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const markFx = dotaFx('particles/units/heroes/hero_earth_spirit/espirit_magnetize_target.vpcf', 'particles/generic/generic_slow_debuff.vpcf')
const blastFx = dotaFx('particles/units/heroes/hero_earth_spirit/espirit_stoneismagnetized_xpld.vpcf', 'particles/abilities/heavy_barrage_explode.vpcf')

interface Mark {
  until: number
  fx: Played
}

/** marksOf are the magnetized enemies, by entity; shared by every cast so a refresh finds them all. */
function marksOf(hero: HeroRuntime): Map<number, Mark> {
  return hero.state('magnetize', () => new Map<number, Mark>())
}

export const magnetize: SimpleSpell = {
  id: 'magnetize',
  name: 'Magnetize',
  short: `Enemies within ${radius} take ${perSecond}/s for ${seconds}s; near a Stone Remnant they make it explode and renew it.`,
  cooldown: 80,
  color: '#f2b35a',
  icon: dotaIcon('earth_spirit_magnetize'),
  anim: 'ability_05_magnetize_ult_vibrate_anim',
  animSeconds: 0.8,
  cast(ctx) {
    const { player, team, hero } = ctx
    const marks = marksOf(hero)
    play(pulseFx, ctx.pawn.position, { points: { 2: { x: 1, y: 0, z: 0 } }, seconds: 2 })
    sound(ctx.pawn.entity, dotaSound('Hero_EarthSpirit.Magnetize.Cast', 'Gigawatt.PowerSurge.Cast', 'ult'))
    const mark = (entity: number, position: import('modlock').Vector, now: number) => {
      const m = marks.get(entity)
      if (m) m.until = now + seconds
      else marks.set(entity, { until: now + seconds, fx: play(markFx, position, { parent: entity, points: { 2: { x: 1, y: 0, z: 0 } } }) })
    }
    for (const t of inRadius(team, ctx.pawn.position, radius)) mark(t.entity, t.position, ctx.now)
    // One ticker runs while any enemy is magnetized (a second cast joins it).
    // lastRun: a world reload drops every ticker, so a stale running flag must not keep a new one from starting.
    const s = hero.state('magnetize_ticker', () => ({ running: false, lastRun: 0 }))
    if (s.running && ctx.now - s.lastRun < 0.5) return true
    s.running = true
    s.lastRun = ctx.now
    let tick = 0
    addTicker((now, dt) => {
      s.lastRun = now
      tick += dt
      const pulse = tick >= 1
      if (pulse) tick -= 1
      for (const [entity, m] of [...marks]) {
        const t = findTarget(team, entity)
        if (!t || now >= m.until) {
          if (t) sound(entity, endSound)
          m.fx.remove()
          marks.delete(entity)
          continue
        }
        if (pulse) hurt(player, entity, perSecond, 'Magnetize')
        // A stone near a magnetized enemy explodes and renews the ones around it.
        for (const r of [...remnantsOf(hero)]) {
          if (r.moving || Math.hypot(r.at.x - t.position.x, r.at.y - t.position.y) > trigger) continue
          play(blastFx, r.at, { points: { 2: { x: 1, y: 0, z: 0 } }, seconds: 2 })
          sound(r.puppet.entity, dotaSound('Hero_EarthSpirit.Magnetize.Target.Tick', 'Gigawatt.StaticCharge.Proc'))
          for (const [other, om] of marks) {
            const o = findTarget(team, other)
            if (o && Math.hypot(r.at.x - o.position.x, r.at.y - o.position.y) <= refresh) om.until = now + seconds
          }
          breakRemnant(hero, r)
        }
      }
      if (marks.size > 0) return true
      s.running = false
      return false
    })
    return true
  },
  dispose(hero) {
    for (const m of marksOf(hero).values()) m.fx.remove()
    marksOf(hero).clear()
    hero.state('magnetize_ticker', () => ({ running: false, lastRun: 0 })).running = false
  },
}
