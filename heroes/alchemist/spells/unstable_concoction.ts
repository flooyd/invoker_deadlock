// Unstable Concoction: press once to start brewing, again to throw the brew
// at the enemy under the crosshair. The longer it brews (up to 5 s) the
// harder it hits: up to 360 damage and a 3.2 s stun to all within 250 of
// where it lands. Left past 5.5 s, it blows up on Alchemist himself.
// Brewing, he runs faster; each second brewed adds a Corrosive Weaponry
// stack to those it hits.
//
// Dota's top level: 775 throw range, 5 s brew, 5.5 s to blow up, 360 max
// damage, 3.2 s max stun (both from a quarter at the start), 250 radius,
// +16% move speed (Deadlock's speed boost), 17 s cooldown (14 here). The
// look is Dota's alchemist_unstable_concoction_timer over him (CP1.y the
// seconds, CP2.x the tenths), the brew flying (CP1 target, CP2 speed) and
// alchemist_unstable_concoction_explosion (CP3) where it bursts, with
// UnstableConcoction.Fuse, .Throw and .Stun.
import { damage } from 'modlock'

import { dotaSound, loopSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { sound, soundAtPoint } from '../../../core/effects'
import { homing } from '../../../core/homing'
import { haste, stun } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { chest, pickTarget } from '../../common'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell, SimpleSpellContext } from '../../simple'
import { corrode } from './corrosive_weaponry'

const range = 775
const brewFull = 5
const blowUp = 5.5
const maxDamage = 360
const maxStun = 3.2
const radius = 250
const speed = 900
const cooldown = 14
const timerFx = dotaOnly('particles/units/heroes/hero_alchemist/alchemist_unstable_concoction_timer.vpcf')
const brew = dotaFx('particles/units/heroes/hero_alchemist/alchemist_unstable_concoction_projectile.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const blast = dotaOnly('particles/units/heroes/hero_alchemist/alchemist_unstable_concoction_explosion.vpcf')
const SOUND = {
  fuse: dotaSound('Hero_Alchemist.UnstableConcoction.Fuse', ''),
  throw: dotaSound('Hero_Alchemist.UnstableConcoction.Throw', 'Abrams.Melee.Swing'),
  stun: dotaSound('Hero_Alchemist.UnstableConcoction.Stun', 'Damage.Send.Crit'),
}

interface BrewState {
  since: number
  timer?: Played
  quiet: () => void
}

function brewOf(hero: HeroRuntime): BrewState {
  return hero.state<BrewState>('concoction', () => ({ since: 0, quiet: () => {} }))
}

function stopBrew(hero: HeroRuntime): void {
  const b = brewOf(hero)
  b.since = 0
  b.timer?.remove()
  b.timer = undefined
  b.quiet()
  b.quiet = () => {}
  hero.note('unstable_concoction', undefined)
}

/** power is the share of the full brew after brewing seconds (a quarter at once, full at 5 s). */
const power = (brewed: number) => Math.min(1, 0.25 + (0.75 * brewed) / brewFull)

function burst(ctx: SimpleSpellContext, at: { x: number; y: number; z: number }, brewed: number): void {
  playIf(blast, at, { points: { 3: at }, seconds: 2 })
  soundAtPoint(at, SOUND.stun, 2)
  const p = power(brewed)
  for (const t of inRadius(ctx.team, at, radius)) {
    hurt(ctx.player, t.entity, maxDamage * p, 'Unstable Concoction')
    stun(t.entity, maxStun * p)
    corrode(t.entity, t.position, Math.floor(brewed))
  }
}

export const unstableConcoction: SimpleSpell = {
  id: 'unstable_concoction',
  name: 'Unstable Concoction',
  short: `Press to brew, again to throw: up to ${maxDamage} and a ${maxStun}s stun within ${radius}u (full at ${brewFull}s); at ${blowUp}s it blows up on you.`,
  cooldown,
  manualCooldown: true,
  color: '#ff8c00',
  icon: dotaIcon('alchemist_unstable_concoction'),
  anim: 'ability_2_gesture',
  animSeconds: 0.4,
  recast(ctx) {
    return brewOf(ctx.hero).since > 0
  },
  cast(ctx) {
    const b = brewOf(ctx.hero)
    if (b.since === 0) {
      b.since = ctx.now
      b.timer = playIf(timerFx, ctx.pawn.position, { parent: ctx.pawn.entity, points: { 1: { x: 0, y: brewFull, z: 0 }, 2: { x: 1, y: 0, z: 0 } } })
      b.quiet = loopSound(ctx.pawn.entity, SOUND.fuse)
      haste(ctx.pawn.entity, blowUp)
      ctx.hero.note('unstable_concoction', 'BREW')
      return true
    }
    const target = pickTarget(ctx, range, 15)
    if (!target) return 'No enemy to throw at'
    const brewed = ctx.now - b.since
    stopBrew(ctx.hero)
    ctx.hero.startCooldown('unstable_concoction', cooldown)
    ctx.hero.look?.play('gesture_abil2_end', 0.4, ctx.now)
    sound(ctx.pawn.entity, SOUND.throw)
    homing({ fx: brew, from: chest(ctx.pawn, 70), target: target.entity, team: ctx.team, speed, arrive: (at) => burst(ctx, at, brewed) })
    return true
  },
  frame(ctx) {
    const b = brewOf(ctx.hero)
    if (b.since === 0) return
    const brewed = ctx.now - b.since
    ctx.hero.note('unstable_concoction', brewed >= brewFull ? 'THROW!' : `${brewed.toFixed(1)}s`)
    if (brewed < blowUp) return
    // Held too long: it goes off in his hands.
    stopBrew(ctx.hero)
    ctx.hero.startCooldown('unstable_concoction', cooldown)
    playIf(blast, ctx.pawn.position, { points: { 3: ctx.pawn.position }, seconds: 2 })
    sound(ctx.pawn.entity, SOUND.stun)
    damage({ victim: ctx.pawn.entity, amount: Math.min(maxDamage, ctx.pawn.health - 1) })
    stun(ctx.pawn.entity, maxStun)
    burst(ctx, ctx.pawn.position, brewFull)
  },
  died(hero) {
    stopBrew(hero)
  },
  dispose(hero) {
    stopBrew(hero)
  },
}
