// Kraken Shell: Tidehunter's thick hide blocks 75 of every attack that hits
// him (half that from creeps and other units), and when he has taken 450
// damage without a 7 s break it sheds every disable on him. Pressed, the
// shell doubles its block for 4 s, but he moves 40% slower.
//
// Dota's top level: 75 block (50% against creeps), the active doubles it
// for 4 s at -40% movement, 30 s cooldown (20 here), a strong dispel after
// 450 damage, the count reset by 7 s without damage. Here the block counts
// against attacks: the mod's own (unit blows, AI heroes' attacks, Roshan)
// and Deadlock's guns. Deadlock's guns hit many times a second for little,
// so a gun hit loses 30% of itself (60% with the active), at most the
// block. The dispel is cleanse (core/status.ts): it ends the mod's own
// disables; a stun the game already gave runs out by itself. The look is
// Dota's: tidehunter_shell over him while the active lasts (CP1 on him),
// tidehunter_krakenshell_purge when it sheds (CP3 on him), with Hero_Tidehunter.KrakenShell.
import type { DamageEvent, Vector } from 'modlock'

import { now } from '../../../core/clock'
import { dotaSound } from '../../../core/dotasound'
import { dotaOnly, playIf, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { addHitFilter } from '../../../core/hits'
import { cleanse, slow } from '../../../core/status'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const block = 75
/** creepShare: Dota's shell blocks half as much from creeps (here: any attacker that isn't a hero). */
const creepShare = 0.5
/** gunShare is how much of one Deadlock gun hit the shell takes, at most the block. */
const gunShare = 0.3
const activeSeconds = 4
const activeFactor = 2
const activeSlow = 0.6
const cleanseAt = 450
const resetSeconds = 7
const shellFx = dotaOnly('particles/units/heroes/hero_tidehunter/tidehunter_shell.vpcf')
const purgeFx = dotaOnly('particles/units/heroes/hero_tidehunter/tidehunter_krakenshell_purge.vpcf')
const SOUND = {
  shell: dotaSound('Hero_Tidehunter.KrakenShell', 'Damage.Receive.Poison'),
}

interface Shell {
  activeUntil: number
  /** taken is the damage counted toward the dispel since lastHit's run began. */
  taken: number
  lastHit: number
  look?: Played
}

/** worn are the Tidehunters alive now, by pawn: the hit filter reads them. */
const worn = new Map<number, { team: number; shell: Shell; seen: number; at: Vector }>()

function shellOf(hero: HeroRuntime): Shell {
  return hero.state<Shell>('kraken_shell', () => ({ activeUntil: 0, taken: 0, lastHit: 0 }))
}

/** blockFor is what the shell takes off one hit from this attacker now. */
function blockFor(shell: Shell, team: number, attacker: number, t: number): number {
  const fromHero = findTarget(team, attacker)?.kind === 'hero'
  return block * (fromHero ? 1 : creepShare) * (t < shell.activeUntil ? activeFactor : 1)
}

/** count adds damage taken toward the dispel and sheds when it is reached. */
function count(shell: Shell, pawn: number, at: Vector, amount: number, t: number): void {
  if (t - shell.lastHit > resetSeconds) shell.taken = 0
  shell.lastHit = t
  shell.taken += amount
  if (shell.taken < cleanseAt) return
  shell.taken = 0
  cleanse(pawn)
  playIf(purgeFx, at, { parent: pawn, follow: { 3: pawn }, seconds: 2 })
  sound(pawn, SOUND.shell)
}

// The mod's own attacks on a Tidehunter (unit blows, AI heroes, Roshan) lose the block.
addHitFilter((victim, amount, attacker, kind) => {
  const w = worn.get(victim)
  const t = now()
  if (!w || t - w.seen > 0.5 || attacker === undefined || attacker === 0) return amount
  const left = kind === 'attack' ? Math.max(0, amount - blockFor(w.shell, w.team, attacker, t)) : amount
  count(w.shell, victim, w.at, left, t)
  return left
})

function unshell(hero: HeroRuntime): void {
  const s = shellOf(hero)
  s.activeUntil = 0
  s.look?.remove()
  s.look = undefined
  hero.note('kraken_shell', undefined)
}

export const krakenShell: SimpleSpell = {
  id: 'kraken_shell',
  name: 'Kraken Shell',
  short: `Passive: blocks ${block} of each attack (${block * creepShare} from creeps), sheds disables after ${cleanseAt} dmg. Press: double block for ${activeSeconds}s, ${Math.round((1 - activeSlow) * 100)}% slower.`,
  cooldown: 20,
  color: '#5fbf8f',
  icon: dotaIcon('tidehunter_kraken_shell'),
  cast(ctx) {
    const s = shellOf(ctx.hero)
    s.activeUntil = ctx.now + activeSeconds
    slow(ctx.pawn.entity, activeSeconds, activeSlow)
    s.look?.remove()
    s.look = playIf(shellFx, ctx.pawn.position, { parent: ctx.pawn.entity, follow: { 1: ctx.pawn.entity } })
    sound(ctx.pawn.entity, SOUND.shell)
    return true
  },
  frame(ctx) {
    const s = shellOf(ctx.hero)
    worn.set(ctx.pawn.entity, { team: ctx.team, shell: s, seen: ctx.now, at: ctx.pawn.position })
    if (s.activeUntil === 0) return
    if (ctx.now >= s.activeUntil) return unshell(ctx.hero)
    ctx.hero.note('kraken_shell', `x2 ${Math.ceil(s.activeUntil - ctx.now)}s`)
  },
  // Deadlock's own hits (guns, troopers): a share of each, at most the block.
  incoming(amount: number, hit: DamageEvent, ctx) {
    if (hit.attacker === 0 || hit.attacker === ctx.pawn.entity) return amount
    const s = shellOf(ctx.hero)
    const most = blockFor(s, ctx.team, hit.attacker, ctx.now)
    const share = gunShare * (ctx.now < s.activeUntil ? activeFactor : 1)
    const left = amount - Math.min(most, amount * share)
    count(s, ctx.pawn.entity, ctx.pawn.position, left, ctx.now)
    return left
  },
  died(hero) {
    unshell(hero)
    shellOf(hero).taken = 0
    for (const [pawn, w] of worn) if (w.shell === shellOf(hero)) worn.delete(pawn)
  },
  dispose(hero) {
    unshell(hero)
    for (const [pawn, w] of worn) if (w.shell === shellOf(hero)) worn.delete(pawn)
  },
}
