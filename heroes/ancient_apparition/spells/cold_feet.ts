// Cold Feet: Ancient Apparition curses the enemy under his crosshair (up to
// 1000 away): 85 damage a second and a 10% slow for 4 s. If it's still within
// 800 of where it stood when cursed, it freezes, stunned for 3 s; running
// further breaks the curse, as in Dota.
import type { Vector } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { slow, stun } from '../../../core/status'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { pickTarget } from '../../common'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell } from '../../simple'
import { iceAmp } from './ice_vortex'

const range = 1000
const seconds = 4
const perSecond = 85
const breakDistance = 800
const freezeSeconds = 3
const curseFx = dotaFx('particles/units/heroes/hero_ancient_apparition/ancient_apparition_cold_feet.vpcf', 'particles/generic/generic_slow_debuff.vpcf')
const markFx = dotaFx('particles/units/heroes/hero_ancient_apparition/ancient_apparition_cold_feet_marker.vpcf', 'particles/abilities/kelvin/kelvin_ice_grenade_slow.vpcf')
const tickSound = dotaSound('Hero_Ancient_Apparition.ColdFeetTick', '')
const frozenFx = dotaFx('particles/units/heroes/hero_ancient_apparition/ancient_apparition_cold_feet_frozen.vpcf', 'particles/abilities/kelvin/kelvin_ice_grenade_slow.vpcf')

interface Curse {
  entity: number
  origin: Vector
  until: number
  next: number
  fx: Played
  mark: Played
}

function cursesOf(hero: HeroRuntime): Curse[] {
  return hero.state<Curse[]>('cold_feet', () => [])
}

function end(list: Curse[], c: Curse): void {
  c.fx.remove()
  c.mark.remove()
  list.splice(list.indexOf(c), 1)
}

export const coldFeet: SimpleSpell = {
  id: 'cold_feet',
  name: 'Cold Feet',
  short: `Curse the enemy you aim at: ${perSecond}/s for ${seconds}s, then frozen ${freezeSeconds}s unless it gets ${breakDistance} away.`,
  cooldown: 9,
  color: '#7fc8ff',
  icon: dotaIcon('ancient_apparition_cold_feet'),
  anim: 'aa_coldfeet_anim',
  animSeconds: 0.5,
  cast(ctx) {
    const t = pickTarget(ctx, range)
    if (!t) return `Aim at an enemy within ${range}`
    const list = cursesOf(ctx.hero)
    const old = list.find((c) => c.entity === t.entity)
    if (old) end(list, old)
    list.push({
      entity: t.entity,
      origin: t.position,
      until: ctx.now + seconds,
      next: ctx.now + 1,
      fx: play(curseFx, t.position, { parent: t.entity, points: { 1: t.position } }),
      mark: play(markFx, t.position, { points: { 1: t.position } }),
    })
    slow(t.entity, seconds, 0.9)
    sound(t.entity, dotaSound('Hero_Ancient_Apparition.ColdFeetCast', 'Ghost.Malice.Cast'))
    return true
  },
  frame(ctx) {
    const list = cursesOf(ctx.hero)
    for (const c of [...list]) {
      const t = findTarget(ctx.team, c.entity)
      if (!t) {
        end(list, c)
        continue
      }
      // Ran far enough: the curse breaks.
      if (Math.hypot(t.position.x - c.origin.x, t.position.y - c.origin.y) > breakDistance) {
        end(list, c)
        continue
      }
      if (ctx.now >= c.next) {
        c.next += 1
        hurt(ctx.player, c.entity, perSecond * iceAmp(ctx.hero, t.position, ctx.now), 'Cold Feet')
        sound(c.entity, tickSound)
      }
      if (ctx.now >= c.until) {
        stun(c.entity, freezeSeconds)
        play(frozenFx, t.position, { parent: c.entity, seconds: freezeSeconds })
        sound(c.entity, dotaSound('Hero_Ancient_Apparition.ColdFeetFreeze', 'Mods.Tech.Arctic.Blast.Freeze.Proc'))
        end(list, c)
      }
    }
  },
  // frame stops while he's dead: end the curses rather than freeze them on their victims.
  died(hero) {
    const list = cursesOf(hero)
    for (const c of [...list]) end(list, c)
  },
  dispose(hero) {
    const list = cursesOf(hero)
    for (const c of [...list]) end(list, c)
  },
}
