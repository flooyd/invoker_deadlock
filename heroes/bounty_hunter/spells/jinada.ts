// Jinada (passive): Bounty Hunter plans his next hit. When it is ready, his
// next blow is a Jinada strike for 175 extra damage, then it recharges for
// 3 s.
//
// Dota's top level: +175 damage, steals 36 gold, 3 s cooldown. Deadlock
// has no gold to steal, so that part is the look only: Dota's
// bounty_hunter_jinada (the coins fly from the victim to him) and
// bounty_hunter_jinada_sparks where it lands, with Jinada. The ready blow
// plays his attack_jinada_anim swing.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { dotaIcon } from '../../../hud/icons'
import type { SimpleSpell } from '../../simple'

const bonus = 175
const recharge = 3
const coins = dotaFx('particles/units/heroes/hero_bounty_hunter/bounty_hunter_jinada.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf')
const sparks = dotaOnly('particles/units/heroes/hero_bounty_hunter/bounty_hunter_jinada_sparks.vpcf')
const jinadaSound = dotaSound('Hero_BountyHunter.Jinada', 'Damage.Send.Crit')
const jinadaSwing = ['attack_jinada_anim', 'attack_jinada_alt_anim'] as const

export const jinada: SimpleSpell = {
  id: 'jinada',
  name: 'Jinada',
  short: `Passive: your next blow deals +${bonus}, then it recharges ${recharge}s.`,
  cooldown: 0,
  passive: true,
  color: '#ffd700',
  icon: dotaIcon('bounty_hunter_jinada'),
  cast() {
    return 'Jinada is passive'
  },
  modifyAttack(amount, target, ctx) {
    if (ctx.hero.cooldownLeft('jinada') > 0) return amount
    ctx.hero.startCooldown('jinada', recharge)
    play(coins, target.position, { points: { 1: ctx.pawn.position }, seconds: 1.5 })
    playIf(sparks, target.position, { seconds: 1 })
    sound(target.entity, jinadaSound)
    return amount + bonus
  },
  frame(ctx) {
    // The swing shows whether the next blow is a Jinada.
    const ready = ctx.hero.cooldownLeft('jinada') <= 0
    const s = ctx.hero.state('jinada', () => ({ ready: false }))
    if (s.ready === ready) return
    s.ready = ready
    ctx.hero.setAttackAnims(ready ? jinadaSwing : undefined)
  },
  dispose(hero) {
    hero.setAttackAnims(undefined)
  },
}
