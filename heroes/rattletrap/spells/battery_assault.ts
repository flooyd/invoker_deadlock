// Battery Assault: Clockwerk's battery discharges for 10.5 s. Every 0.7 s a
// burst of shrapnel flies from him into a random enemy within 275: 95 damage
// and a mini-stun. He walks, attacks and casts while it runs.
//
// Dota's top level: 275 radius, 10.5 s, a pulse every 0.7 s, 95 magical
// damage, a 0.1 s mini-stun per pulse, 18 s cooldown (14 here, a shooter's
// pace), no cast point. A pulse with no enemy in reach still crackles, as in
// Dota. The look is Dota's: rattletrap_battery_assault on him while it runs
// (its sparks fly to CP1, his body, at most CP2.x a second) and
// rattletrap_battery_shrapnel from him into each unit hit (CP1 the unit),
// with Hero_Rattletrap.Battery_Assault (the loop),
// Hero_Rattletrap.Battery_Assault_Launch and _Impact.
import { dotaSound, repeatSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { stun } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const radius = 275
const seconds = 10.5
const interval = 0.7
const damage = 95
const ministun = 0.1
/** loopSeconds is battery_assault_loop's length: it is played again this often. */
const loopSeconds = 2.85
const batteryFx = dotaFx('particles/units/heroes/hero_rattletrap/rattletrap_battery_assault.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf')
const shrapnelFx = dotaOnly('particles/units/heroes/hero_rattletrap/rattletrap_battery_shrapnel.vpcf')
const SOUND = {
  loop: dotaSound('Hero_Rattletrap.Battery_Assault', ''),
  launch: dotaSound('Hero_Rattletrap.Battery_Assault_Launch', 'Damage.Send.Crit'),
  impact: dotaSound('Hero_Rattletrap.Battery_Assault_Impact', 'Damage.Receive.Poison'),
}

interface Battery {
  until: number
  next: number
  look: Played | undefined
  quiet: () => void
}

function batteryOf(hero: HeroRuntime): Battery {
  return hero.state<Battery>('battery_assault', () => ({ until: 0, next: 0, look: undefined, quiet: () => {} }))
}

function stop(hero: HeroRuntime): void {
  const b = batteryOf(hero)
  b.until = 0
  b.look?.remove()
  b.look = undefined
  b.quiet()
  b.quiet = () => {}
  hero.note('battery_assault', undefined)
}

export const batteryAssault: SimpleSpell = {
  id: 'battery_assault',
  name: 'Battery Assault',
  short: `For ${seconds}s, every ${interval}s shrapnel hits a random enemy within ${radius}u: ${damage} dmg and a mini-stun.`,
  cooldown: 14,
  color: '#ffcf4a',
  icon: dotaIcon('rattletrap_battery_assault'),
  anim: 'battery_assault',
  animSeconds: 0.97,
  cast(ctx) {
    stop(ctx.hero)
    const b = batteryOf(ctx.hero)
    const me = ctx.pawn.entity
    b.until = ctx.now + seconds
    b.next = ctx.now
    b.look = play(batteryFx, ctx.pawn.position, { parent: me, follow: { 1: me }, points: { 2: { x: 600, y: 0, z: 0 } } })
    b.quiet = repeatSound(me, SOUND.loop, loopSeconds)
    return true
  },
  frame(ctx) {
    const b = batteryOf(ctx.hero)
    if (b.until === 0) return
    if (ctx.now >= b.until) return stop(ctx.hero)
    ctx.hero.note('battery_assault', `${Math.ceil(b.until - ctx.now)}s`)
    if (ctx.now < b.next) return
    b.next += interval
    const me = ctx.pawn.entity
    sound(me, SOUND.launch)
    const near = inRadius(ctx.team, ctx.pawn.position, radius)
    const t = near[Math.floor(Math.random() * near.length)]
    if (!t) return
    playIf(shrapnelFx, ctx.pawn.position, { parent: me, follow: { 1: t.entity }, seconds: 1 })
    sound(t.entity, SOUND.impact)
    hurt(ctx.player, t.entity, damage, 'Battery Assault')
    stun(t.entity, ministun)
  },
  died(hero) {
    stop(hero)
  },
  dispose(hero) {
    stop(hero)
  },
}
