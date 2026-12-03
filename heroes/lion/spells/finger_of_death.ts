// Finger of Death: Lion rips at the enemy in front of him and tries to turn it
// inside out: 800 damage a moment later, +20 for good for every enemy hero
// it (or his fist) has killed. Then his hand stays empowered for 20 s: his
// attacks deal +40, cleave 25% onto enemies around the one he hits, and he
// moves faster.
//
// Dota's top level: 900 range, 0.25 s delay, 800 + 20 a kill, 30 s cooldown
// (with Aghanim's; 110/70/30 by level). In Dota the fist makes his attack a
// melee punch; his bolt here stays ranged, with the fist's damage, cleave and
// speed. The look is Dota's: lion_spell_finger_of_death from his hand (CP0, on
// attach_attack2) to the target (CP1, CP2), lion_fistofdeath_buff on him
// while the fist lasts, with FingerOfDeath and FingerOfDeathImpact.
import { after } from 'modlock'

import { HandPoints } from '../../../core/attack'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { haste } from '../../../core/status'
import { findTarget, inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import { chest, handOf, pickTarget, vitals } from '../../common'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const range = 900
const delay = 0.25
const damage = 800
const perKill = 20
const fistSeconds = 20
const fistDamage = 40
const cleave = 0.25
const cleaveRadius = 220
const finger = dotaFx('particles/units/heroes/hero_lion/lion_spell_finger_of_death.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const fistFx = dotaOnly('particles/units/heroes/hero_lion/lion_fistofdeath_buff.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Lion.FingerOfDeath', '', 'ult'),
  impact: dotaSound('Hero_Lion.FingerOfDeathImpact', 'Damage.Send.Crit', 'ult'),
}

interface FingerState {
  kills: number
  fistUntil: number
  nextHaste: number
  fist?: Played
}

/**
 * lionHands keeps markers on Lion's hand (attach_attack2), off hand and mouth,
 * synced every frame: a marker reads its attachment's position only after the
 * frame it was made, so a cast can't make its own.
 */
export function lionHands(hero: HeroRuntime): HandPoints {
  return hero.state('lion_hands', () => new HandPoints(['attach_attack2', 'attach_attack1', 'attach_mouth']))
}

function fingerOf(hero: HeroRuntime): FingerState {
  return hero.state<FingerState>('finger_of_death', () => ({ kills: 0, fistUntil: 0, nextHaste: 0 }))
}

function unclench(hero: HeroRuntime): void {
  const f = fingerOf(hero)
  f.fistUntil = 0
  f.fist?.remove()
  f.fist = undefined
  hero.note('finger_of_death', f.kills > 0 ? `+${f.kills * perKill}` : undefined)
}

export const fingerOfDeath: SimpleSpell = {
  id: 'finger_of_death',
  name: 'Finger of Death',
  short: `${damage} dmg (+${perKill} per hero killed), then ${fistSeconds}s of +${fistDamage} attacks that cleave ${cleave * 100}%.`,
  cooldown: 30,
  color: '#e0402a',
  icon: dotaIcon('lion_finger_of_death'),
  anim: 'finger_anim',
  animSeconds: 0.7,
  cast(ctx) {
    const target = pickTarget(ctx, range, 12)
    if (!target) return 'No enemy for Finger of Death'
    const { player, team, hero } = ctx
    const hand = lionHands(hero).entity(0)
    play(finger, lionHands(hero).position(0) ?? handOf(ctx), {
      ...(hand !== undefined ? { parent: hand } : {}),
      follow: { 1: target.entity },
      points: { 2: chest(target) },
      seconds: 2,
    })
    sound(ctx.pawn.entity, SOUND.cast)
    const f = fingerOf(hero)
    after(delay, () => {
      if (!findTarget(team, target.entity)) return
      const before = vitals(target.entity)
      const blow = damage + f.kills * perKill
      hurt(player, target.entity, blow, 'Finger of Death')
      sound(target.entity, SOUND.impact)
      if (target.kind === 'hero' && before && blow >= before.health) {
        f.kills++
        hero.say(`Finger of Death: +${f.kills * perKill}`, 2)
      }
    })
    f.fist?.remove()
    f.fistUntil = ctx.now + fistSeconds
    f.fist = playIf(fistFx, ctx.pawn.position, { parent: ctx.pawn.entity })
    return true
  },
  frame(ctx) {
    lionHands(ctx.hero).sync(ctx.hero.look)
    const f = fingerOf(ctx.hero)
    if (f.fistUntil === 0) return
    if (ctx.now >= f.fistUntil) return unclench(ctx.hero)
    ctx.hero.note('finger_of_death', `fist ${Math.ceil(f.fistUntil - ctx.now)}s`)
    if (ctx.now >= f.nextHaste) {
      f.nextHaste = ctx.now + 0.5
      haste(ctx.pawn.entity, 1)
    }
  },
  modifyAttack(amount, _target, ctx) {
    return ctx.now < fingerOf(ctx.hero).fistUntil ? amount + fistDamage : amount
  },
  attackHit(target, ctx) {
    const f = fingerOf(ctx.hero)
    if (ctx.now >= f.fistUntil) return
    const amount = ((ctx.hero.attack?.damage ?? 50) + fistDamage) * cleave
    for (const t of inRadius(ctx.team, target.position, cleaveRadius)) {
      if (t.entity !== target.entity) hurt(ctx.player, t.entity, amount, 'Fist of Death cleave')
    }
  },
  died(hero) {
    unclench(hero)
  },
  dispose(hero) {
    unclench(hero)
    lionHands(hero).clear()
  },
}
