// Rupture: Bloodseeker tears open the enemy under the crosshair. It loses 10%
// of its current health at once, then for 11 s every step it takes bleeds
// it: 55% of the distance it moves comes off as damage.
//
// Dota's top level: 800 range, 10% current health at once, 55% of distance
// moved (counted up to 1300 units in 0.25 s, so blinks count but a teleport
// doesn't), 11 s, 65 s cooldown (50 here). Bloodrage amplifies it. The look
// is Dota's bloodseeker_rupture_nuke as it opens and bloodseeker_rupture on
// the unit while it bleeds, with rupture.cast, rupture and the rupture_FP
// loop on the victim.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { flatDistance } from '../../../core/math'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { pickTarget, vitals } from '../../common'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell } from '../../simple'
import { bloodAmp } from './bloodrage'

const range = 800
const seconds = 11
const opening = 0.1
const perUnit = 0.55
const tick = 0.25
const maxStep = 1300
const bleed = dotaFx('particles/units/heroes/hero_bloodseeker/bloodseeker_rupture.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const nuke = dotaOnly('particles/units/heroes/hero_bloodseeker/bloodseeker_rupture_nuke.vpcf')
const SOUND = {
  cast: dotaSound('hero_bloodseeker.rupture.cast', 'Abrams.Melee.Swing', 'ult'),
  open: dotaSound('hero_bloodseeker.rupture', 'Damage.Send.Crit'),
  bleeding: dotaSound('hero_bloodseeker.rupture_FP', ''),
}

interface Ruptured {
  entity: number
  until: number
  next: number
  last: { x: number; y: number; z: number }
  shown?: Played
}

function rupturesOf(hero: HeroRuntime): Ruptured[] {
  return hero.state<Ruptured[]>('rupture', () => [])
}

function close(hero: HeroRuntime): void {
  const list = rupturesOf(hero)
  for (const r of list) r.shown?.remove()
  list.length = 0
  hero.note('rupture', undefined)
}

export const rupture: SimpleSpell = {
  id: 'rupture',
  name: 'Rupture',
  short: `Rupture an enemy: ${opening * 100}% of its health now, then ${perUnit * 100}% of every unit it moves as damage for ${seconds}s.`,
  cooldown: 50,
  color: '#a00018',
  icon: dotaIcon('bloodseeker_rupture'),
  anim: 'cast4_rupture_anim',
  animSeconds: 0.5,
  cast(ctx) {
    const target = pickTarget(ctx, range, 15)
    if (!target) return 'No enemy to rupture'
    const v = vitals(target.entity)
    playIf(nuke, target.position, { parent: target.entity, seconds: 1.5 })
    sound(ctx.pawn.entity, SOUND.cast)
    sound(target.entity, SOUND.open)
    sound(target.entity, SOUND.bleeding)
    if (v) hurt(ctx.player, target.entity, v.health * opening * bloodAmp(ctx.hero, ctx.now), 'Rupture')
    const list = rupturesOf(ctx.hero)
    const old = list.find((r) => r.entity === target.entity)
    if (old) {
      old.until = ctx.now + seconds
      return true
    }
    list.push({
      entity: target.entity,
      until: ctx.now + seconds,
      next: ctx.now + tick,
      last: target.position,
      shown: play(bleed, target.position, { parent: target.entity, seconds }),
    })
    return true
  },
  frame(ctx) {
    const list = rupturesOf(ctx.hero)
    if (list.length === 0) return
    for (let i = list.length - 1; i >= 0; i--) {
      const r = list[i]
      const t = findTarget(ctx.team, r.entity)
      if (!t || ctx.now >= r.until) {
        r.shown?.remove()
        list.splice(i, 1)
        continue
      }
      if (ctx.now < r.next) continue
      r.next += tick
      const moved = flatDistance(t.position, r.last)
      r.last = t.position
      if (moved > 2 && moved <= maxStep) hurt(ctx.player, r.entity, moved * perUnit * bloodAmp(ctx.hero, ctx.now), 'Rupture bleed')
    }
    const left = list.reduce((m, r) => Math.max(m, r.until - ctx.now), 0)
    ctx.hero.note('rupture', list.length ? `${Math.ceil(left)}s` : undefined)
  },
  died(hero) {
    close(hero)
  },
  dispose(hero) {
    close(hero)
  },
}
