// Spin Web: Broodmother spins a web 900 wide at the crosshair. Webs stay
// until she spins more than 9 (the oldest goes); inside any of them she runs
// faster.
//
// Dota's top level: 1200 range, 900 radius, at most 9 webs, never expire,
// +40% move speed and free pathing inside, charges instead of a cooldown
// (a 2 s cooldown here). The speed is Deadlock's speed boost; there is no
// free pathing. The look is Dota's broodmother_spin_web_cast thrown from her
// to the spot (CP1 its end) and broodmother_web lying there (CP1.x the
// radius), with SpinWebCast.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { flatDistance } from '../../../core/math'
import { haste } from '../../../core/status'
import { dotaIcon } from '../../../hud/icons'
import type { Vector } from 'modlock'
import { groundPoint, handOf } from '../../common'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const range = 1200
const radius = 900
const maxWebs = 9
const web = dotaFx('particles/units/heroes/hero_broodmother/broodmother_web.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const throwFx = dotaOnly('particles/units/heroes/hero_broodmother/broodmother_spin_web_cast.vpcf')
const castSound = dotaSound('Hero_Broodmother.SpinWebCast', 'Abrams.Melee.Swing')

interface Web {
  at: Vector
  shown: Played
}

interface WebState {
  webs: Web[]
  nextHaste: number
}

function websOf(hero: HeroRuntime): WebState {
  return hero.state<WebState>('spin_web', () => ({ webs: [], nextHaste: 0 }))
}

/** onWeb reports whether a point is inside one of Broodmother's webs. */
export function onWeb(hero: HeroRuntime, p: Vector): boolean {
  return websOf(hero).webs.some((w) => flatDistance(w.at, p) <= radius)
}

export const spinWeb: SimpleSpell = {
  id: 'spin_web',
  name: 'Spin Web',
  short: `A ${radius}u web at the crosshair (up to ${maxWebs}, never expire); inside one you run faster.`,
  cooldown: 2,
  color: '#d8d8d8',
  icon: dotaIcon('broodmother_spin_web'),
  anim: 'broodmother_cast2_spin_web_anim',
  animSeconds: 0.4,
  cast(ctx) {
    const at = groundPoint(ctx, range)
    const s = websOf(ctx.hero)
    playIf(throwFx, handOf(ctx), { points: { 1: at }, seconds: 1 })
    sound(ctx.pawn.entity, castSound)
    s.webs.push({ at, shown: play(web, at, { points: { 1: { x: radius, y: 0, z: 0 }, 2: at, 3: at } }) })
    while (s.webs.length > maxWebs) s.webs.shift()?.shown.remove()
    return true
  },
  frame(ctx) {
    const s = websOf(ctx.hero)
    const inside = s.webs.length > 0 && onWeb(ctx.hero, ctx.pawn.position)
    ctx.hero.note('spin_web', s.webs.length ? `${s.webs.length}${inside ? ' ON' : ''}` : undefined)
    if (!inside || ctx.now < s.nextHaste) return
    s.nextHaste = ctx.now + 0.25
    haste(ctx.pawn.entity, 0.4)
  },
  dispose(hero) {
    const s = websOf(hero)
    for (const w of s.webs) w.shown.remove()
    s.webs = []
  },
}
