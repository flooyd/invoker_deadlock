// Wild Axes: Beastmaster hurls his two axes out to the crosshair on curving
// paths, and they swing back to him. Each axe cuts each enemy once for 165
// and leaves a stack for 13 s: every stack makes Beastmaster's own blows and
// spells hit it 7% harder.
//
// Dota's top level: 1500 range, 165 an axe, 7% amplify a stack for 13 s,
// 8 s cooldown. Each axe here is Dota's beastmaster_wildaxe riding a point
// the mod flies; beastmaster_wildaxes_hit where it cuts and
// beastmaster_wildaxe_debuff on the marked, with Wild_Axes and
// Wild_Axes_Damage.
import type { Vector } from 'modlock'

import { now } from '../../../core/clock'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, Marks, play, playIf } from '../../../core/dotafx'
import { addTicker, sound } from '../../../core/effects'
import { add, flat, rotateFlat, scale, sub } from '../../../core/math'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { groundPoint } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const range = 1500
const damage = 165
const ampPerStack = 0.07
const maxStacks = 10
const debuff = 13
const speed = 1300
const spread = 260
const reach = 140
const axeFx = dotaFx('particles/units/heroes/hero_beastmaster/beastmaster_wildaxe.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const cut = dotaOnly('particles/units/heroes/hero_beastmaster/beastmaster_wildaxes_hit.vpcf')
const marked = new Marks(dotaOnly('particles/units/heroes/hero_beastmaster/beastmaster_wildaxe_debuff.vpcf'), 0)
const SOUND = {
  throw: dotaSound('Hero_Beastmaster.Wild_Axes', 'Abrams.Melee.Swing'),
  hit: dotaSound('Hero_Beastmaster.Wild_Axes_Damage', 'Damage.Send.Crit'),
}

const stacks = new Map<number, { n: number; until: number }>()

/** axeAmp is how much harder Beastmaster (and his beasts) hit entity: 1 + 7% a stack. */
export function axeAmp(entity: number): number {
  const s = stacks.get(entity)
  return s && now() < s.until ? 1 + ampPerStack * s.n : 1
}

export const wildAxes: SimpleSpell = {
  id: 'wild_axes',
  name: 'Wild Axes',
  short: `Two axes fly to the crosshair and back: ${damage} each, and +${ampPerStack * 100}% to your hits on the cut for ${debuff}s a stack.`,
  cooldown: 8,
  color: '#c08040',
  icon: dotaIcon('beastmaster_wild_axes'),
  anim: 'cast1_wild_axes_start_anim',
  animSeconds: 0.4,
  cast(ctx) {
    const start = { ...ctx.pawn.position, z: ctx.pawn.position.z + 60 }
    const end = { ...groundPoint(ctx, range), z: start.z }
    const line = sub(end, start)
    const len = Math.max(200, Math.hypot(line.x, line.y))
    const side = rotateFlat(flat(line), 90)
    const out = len / speed
    const { player, team } = ctx
    const me = ctx.pawn.entity
    sound(me, SOUND.throw)
    for (const sign of [1, -1]) {
      const at = (u: number, back: number): Vector => {
        // Out along a bow on one side, back along the other.
        const k = back < 0 ? u : 1 - u
        const base = add(start, scale(line, k))
        return add(base, scale(side, sign * spread * Math.sin(Math.PI * k) * (back < 0 ? 1 : -1)))
      }
      const shown = play(axeFx, start)
      const cutAlready = new Set<number>()
      const began = ctx.now
      addTicker((t) => {
        const s = t - began
        const goingOut = s < out
        const u = Math.min(1, goingOut ? s / out : (s - out) / out)
        const here = at(u, goingOut ? -1 : 1)
        shown.move(here)
        for (const v of inRadius(team, here, reach)) {
          if (cutAlready.has(v.entity)) continue
          cutAlready.add(v.entity)
          playIf(cut, v.position, { points: { 1: v.position }, seconds: 1.2 })
          sound(v.entity, SOUND.hit)
          hurt(player, v.entity, damage * axeAmp(v.entity), 'Wild Axes')
          const prior = stacks.get(v.entity)
          stacks.set(v.entity, { n: Math.min(maxStacks, (prior && t < prior.until ? prior.n : 0) + 1), until: t + debuff })
          marked.mark(v.entity, v.position, t + debuff)
        }
        if (s < out * 2) return true
        shown.remove()
        return false
      })
    }
    return true
  },
  modifyAttack(amount, target) {
    return amount * axeAmp(target.entity)
  },
  frame(ctx) {
    marked.sweep(ctx.now)
  },
}
