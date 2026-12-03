// Blade Fury: Juggernaut spins for 5 s, cutting every enemy within 260 five
// times a second (Dota's level-4 numbers; the ticks don't crit, Dota's
// can_crit is 0). He walks and attacks while he spins, as with Dota's
// Aghanim's Scepter: his attacks deal 75% damage (scepter_attack_damage_pct)
// and still crit. He swings with Dota's own spinning attacks
// (bladefury_attack_01/02) and goes back to the spin loop between them. (Dota
// also makes him debuff immune; nothing here debuffs the player.)
import { dotaSound, repeatSound } from '../../../core/dotasound'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { chest } from '../../common'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const seconds = 5
const radius = 260
const perSecond = 175
const tick = 0.2
/** attackScale is the attack damage while spinning (Dota's Scepter: 75%). */
const attackScale = 0.75
/** spinAnim loops (it is authored looping); spinAttacks are Dota's attacks made mid-spin. */
const spinAnim = 'attack_spin_anim'
const spinAttacks = ['bladefury_attack_01', 'bladefury_attack_02']
/** spinLoopSeconds is bladefury_start_loop's length: it is played again this often. */
const spinLoopSeconds = 1.15
const spinFx = dotaFx('particles/units/heroes/hero_juggernaut/juggernaut_blade_fury.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf')
const cutFx = dotaFx('particles/units/heroes/hero_juggernaut/juggernaut_blade_fury_tgt.vpcf', 'particles/abilities/melee/melee_impact_heavy.vpcf')

interface Spin {
  until: number
  next: number
  fx: Played | undefined
  /** cutFxAt throttles the per-target cut effect, by entity. */
  cutFxAt: Map<number, number>
  /** stopSound ends the spin's whirr. */
  stopSound: () => void
}

function spinOf(hero: HeroRuntime): Spin {
  return hero.state<Spin>('blade_fury', () => ({ until: 0, next: 0, fx: undefined, cutFxAt: new Map(), stopSound: () => {} }))
}

/** spinning reports whether Blade Fury is on (Omnislash keeps the spin's own animation out of its way). */
export function spinning(hero: HeroRuntime, now: number): boolean {
  return now < spinOf(hero).until
}

function stop(hero: HeroRuntime, quiet = false): void {
  const s = spinOf(hero)
  s.fx?.remove()
  s.fx = undefined
  s.until = 0
  s.cutFxAt.clear()
  s.stopSound()
  s.stopSound = () => {}
  // His sword swings again.
  hero.setAttackAnims(undefined)
  hero.note('blade_fury', undefined)
  const pawn = hero.player.pawn()
  if (!quiet && pawn) sound(pawn.entity, dotaSound('Hero_Juggernaut.BladeFuryStop', 'MoKrill.Burrow.Spin.End'))
}

export const bladeFury: SimpleSpell = {
  id: 'blade_fury',
  name: 'Blade Fury',
  short: `Spin for ${seconds}s: ${perSecond}/s to enemies within ${radius}. You can move, and attack for ${attackScale * 100}% damage.`,
  cooldown: 18,
  color: '#e8a040',
  icon: dotaIcon('juggernaut_blade_fury'),
  cast(ctx) {
    const s = spinOf(ctx.hero)
    s.fx?.remove()
    s.until = ctx.now + seconds
    s.next = ctx.now
    s.fx = play(spinFx, ctx.pawn.position, { parent: ctx.pawn.entity, points: { 5: { x: radius, y: 0, z: 0 } } })
    ctx.hero.look?.hold(spinAnim, seconds, ctx.now)
    ctx.hero.setAttackAnims(spinAttacks)
    s.stopSound()
    s.stopSound = repeatSound(ctx.pawn.entity, dotaSound('Hero_Juggernaut.BladeFuryStart', 'MoKrill.Burrow.Spin'), spinLoopSeconds)
    return true
  },
  frame(ctx) {
    const s = spinOf(ctx.hero)
    if (s.until === 0) return
    if (ctx.now >= s.until || ctx.pawn.health <= 0) return stop(ctx.hero)
    ctx.hero.note('blade_fury', `${(s.until - ctx.now).toFixed(1)}s`)
    // An attack or Omnislash played over the spin: spin again once it's done.
    const look = ctx.hero.look
    if (look && ctx.hero.channeling === undefined && look.castEnds <= ctx.now) look.hold(spinAnim, s.until - ctx.now, ctx.now)
    while (ctx.now >= s.next) {
      s.next += tick
      for (const t of inRadius(ctx.team, ctx.pawn.position, radius)) {
        hurt(ctx.player, t.entity, perSecond * tick, 'Blade Fury')
        if ((s.cutFxAt.get(t.entity) ?? 0) <= ctx.now) {
          s.cutFxAt.set(t.entity, ctx.now + 0.6)
          play(cutFx, chest(t), { points: { 2: chest(ctx.pawn), 3: chest(t) }, seconds: 1 })
          sound(t.entity, dotaSound('Hero_Juggernaut.BladeFury.Impact', 'Shiv.Dash.HitEnemy'))
        }
      }
    }
  },
  modifyAttack(amount, _target, ctx) {
    return spinning(ctx.hero, ctx.now) ? amount * attackScale : amount
  },
  died(hero) {
    stop(hero, true)
  },
  dispose(hero) {
    stop(hero, true)
  },
}
