// Bristleback (passive): hits from behind him lose 40% on his quills, and from
// the sides 20%. Every 200 damage that comes from behind (counted before the
// cut) sets off a Quill Spray on its own, with no cooldown.
//
// Dota's top level. "Behind" is where he aims: more than 110° off his facing
// is the back, 70-110° the sides; the attacker is the unit the hit came from
// (a summon's hits come from its owner). The look is Dota's
// bristleback_back_dmg on the back (CP1 on him) and bristleback_side_dmg on a
// side, with Hero_Bristleback.Bristleback.
import { dotaSound } from '../../../core/dotasound'
import { dotaOnly, playIf } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import type { HeroRuntime, SimpleSpell } from '../../simple'
import { sprayQuills } from './quill_spray'

const backCut = 0.4
const sideCut = 0.2
const threshold = 200
const backFx = dotaOnly('particles/units/heroes/hero_bristleback/bristleback_back_dmg.vpcf')
const sideFx = dotaOnly('particles/units/heroes/hero_bristleback/bristleback_side_dmg.vpcf')
const hitSound = dotaSound('Hero_Bristleback.Bristleback', '')

function storeOf(hero: HeroRuntime): { back: number; shownAt: number } {
  return hero.state('bristleback', () => ({ back: 0, shownAt: 0 }))
}

export const bristlebackPassive: SimpleSpell = {
  id: 'bristleback',
  name: 'Bristleback',
  short: `Passive: ${backCut * 100}% less damage from behind, ${sideCut * 100}% from the sides; every ${threshold} from behind sprays quills.`,
  cooldown: 0,
  color: '#a8743a',
  icon: dotaIcon('bristleback_bristleback'),
  passive: true,
  cast: () => 'Bristleback is passive',
  incoming(amount, hit, ctx) {
    const foe = hit.attacker ? findTarget(ctx.team, hit.attacker) : undefined
    if (!foe || amount <= 0) return amount
    const dx = foe.position.x - ctx.pawn.position.x
    const dy = foe.position.y - ctx.pawn.position.y
    if (Math.hypot(dx, dy) < 1) return amount
    const yaw = (ctx.pawn.eyeAngles.yaw * Math.PI) / 180
    const cos = (dx * Math.cos(yaw) + dy * Math.sin(yaw)) / Math.hypot(dx, dy)
    const off = (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI
    if (off < 70) return amount
    const back = off > 110
    const s = storeOf(ctx.hero)
    if (ctx.now - s.shownAt > 0.4) {
      s.shownAt = ctx.now
      playIf(back ? backFx : sideFx, ctx.pawn.position, { parent: ctx.pawn.entity, follow: { 1: ctx.pawn.entity }, seconds: 1 })
      sound(ctx.pawn.entity, hitSound)
    }
    if (back) {
      s.back += amount
      if (s.back >= threshold) {
        s.back -= threshold
        sprayQuills(ctx, 'Bristleback quills')
      }
      ctx.hero.note('bristleback', `${Math.round(s.back)}/${threshold}`)
    }
    return amount * (1 - (back ? backCut : sideCut))
  },
  dispose(hero) {
    hero.note('bristleback', undefined)
  },
}
