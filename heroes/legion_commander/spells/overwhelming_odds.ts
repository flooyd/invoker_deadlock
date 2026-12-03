// Overwhelming Odds: Legion Commander turns her foes' numbers against them.
// Arrows rain on every enemy around her: a moment's full stop (Dota's 100%
// slow for 0.3 s) and damage that grows with each unit caught (more for
// heroes), and she gains attack speed for 6 s.
//
// Dota's top level: 600 radius, 18 s cooldown, 130 base, +130 a hero, +20 a
// creep, +125 attack speed (about 1.6x the attack rate here). The look is
// Dota's: legion_commander_odds at her feet (CP4 = radius, CP5.x = arrows),
// legion_commander_odds_dmga on each unit hit, legion_commander_odds_buff on
// her while the speed lasts.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { sound, soundAtPoint } from '../../../core/effects'
import { slow } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const radius = 600
const base = 130
const perHero = 130
const perUnit = 20
const seconds = 6
const attackSpeed = 1.6
const odds = dotaFx('particles/units/heroes/hero_legion_commander/legion_commander_odds.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const struck = dotaOnly('particles/units/heroes/hero_legion_commander/legion_commander_odds_dmga.vpcf')
const buff = dotaOnly('particles/units/heroes/hero_legion_commander/legion_commander_odds_buff.vpcf')
const SOUND = {
  cast: dotaSound('Hero_LegionCommander.Overwhelming.Cast', ''),
  location: dotaSound('Hero_LegionCommander.Overwhelming.Location', 'Abrams.Melee.Swing'),
  hero: dotaSound('Hero_LegionCommander.Overwhelming.Hero', ''),
  creep: dotaSound('Hero_LegionCommander.Overwhelming.Creep', ''),
  buff: dotaSound('Hero_LegionCommander.Overwhelming.Buff', ''),
}

interface OddsState {
  until: number
  shown?: Played
}

function oddsOf(hero: HeroRuntime): OddsState {
  return hero.state<OddsState>('overwhelming_odds', () => ({ until: 0 }))
}

function end(hero: HeroRuntime): void {
  const s = oddsOf(hero)
  s.until = 0
  s.shown?.remove()
  s.shown = undefined
  hero.setAttackSpeed(1)
  hero.note('overwhelming_odds', undefined)
}

export const overwhelmingOdds: SimpleSpell = {
  id: 'overwhelming_odds',
  name: 'Overwhelming Odds',
  short: `${base} dmg in ${radius}u, +${perHero} per hero and +${perUnit} per unit caught; ${attackSpeed}x attack speed for ${seconds}s.`,
  cooldown: 18,
  color: '#e8b13a',
  icon: dotaIcon('legion_commander_overwhelming_odds'),
  anim: 'legion_commander_overodds_anim',
  animSeconds: 0.6,
  cast(ctx) {
    const at = ctx.pawn.position
    const caught = inRadius(ctx.team, at, radius)
    const heroes = caught.filter((t) => t.kind === 'hero').length
    const amount = base + heroes * perHero + (caught.length - heroes) * perUnit
    play(odds, at, {
      points: { 4: { x: radius, y: radius, z: radius }, 1: at, 3: at, 5: { x: 12 + caught.length * 2, y: 0, z: 0 }, 6: at },
      seconds: 2.5,
    })
    sound(ctx.pawn.entity, SOUND.cast)
    soundAtPoint(at, SOUND.location)
    for (const t of caught) {
      hurt(ctx.player, t.entity, amount, 'Overwhelming Odds')
      slow(t.entity, 0.3, 0.05)
      playIf(struck, t.position, { parent: t.entity, seconds: 1.5 })
      sound(t.entity, t.kind === 'hero' ? SOUND.hero : SOUND.creep)
    }
    const s = oddsOf(ctx.hero)
    s.shown?.remove()
    s.until = ctx.now + seconds
    s.shown = playIf(buff, at, { parent: ctx.pawn.entity, points: { 2: { x: 1, y: 1, z: 1 } } })
    ctx.hero.setAttackSpeed(attackSpeed)
    sound(ctx.pawn.entity, SOUND.buff)
    if (caught.length > 0) ctx.hero.say(`${caught.length} caught: ${amount} each`, 1.5)
    return true
  },
  frame(ctx) {
    const s = oddsOf(ctx.hero)
    if (s.until === 0) return
    if (ctx.now >= s.until) return end(ctx.hero)
    ctx.hero.note('overwhelming_odds', `${Math.ceil(s.until - ctx.now)}s`)
  },
  died(hero) {
    end(hero)
  },
  dispose(hero) {
    end(hero)
  },
}
