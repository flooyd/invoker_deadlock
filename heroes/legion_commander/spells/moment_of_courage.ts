// Moment of Courage (passive): every 4th hit Legion Commander takes from a
// foe close by, she answers at once. She counter-attacks that foe with her
// full attack (and her Duel winnings), and heals 85% of the damage dealt.
//
// Dota's top level: 4 attacks to trigger, 85% lifesteal, 0.3 s between
// procs. The game can't tell an attack from a spell here, so every hit from
// an enemy within 450 counts. The look is Dota's legion_commander_courage_hit
// (CP1 draws her own model's sword: her Dota model) with
// Hero_LegionCommander.Courage, and her parry-and-riposte animation.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import { chest } from '../../common'
import type { HeroRuntime, SimpleSpell } from '../../simple'
import { duelBonus } from './duel'

const hitsToTrigger = 4
const lifesteal = 0.85
const reach = 450
const procCooldown = 0.3
const courage = dotaFx('particles/units/heroes/hero_legion_commander/legion_commander_courage_hit.vpcf', 'particles/abilities/melee/melee_impact_heavy.vpcf')
const struck = dotaOnly('particles/units/heroes/hero_legion_commander/legion_commander_courage_tgt.vpcf')
const courageSound = dotaSound('Hero_LegionCommander.Courage', 'Damage.Send.Crit')

function countOf(hero: HeroRuntime): { hits: number; ready: number } {
  return hero.state('moment_of_courage', () => ({ hits: 0, ready: 0 }))
}

export const momentOfCourage: SimpleSpell = {
  id: 'moment_of_courage',
  name: 'Moment of Courage',
  short: `Passive: every ${hitsToTrigger}th hit from a foe within ${reach}u, counter-attack it and heal ${lifesteal * 100}% of the damage.`,
  cooldown: 0,
  color: '#d9a441',
  icon: dotaIcon('legion_commander_moment_of_courage'),
  passive: true,
  cast: () => 'Moment of Courage is passive',
  incoming(amount, hit, ctx) {
    const foe = hit.attacker ? findTarget(ctx.team, hit.attacker) : undefined
    if (!foe || amount <= 0) return amount
    if (Math.hypot(foe.position.x - ctx.pawn.position.x, foe.position.y - ctx.pawn.position.y) > reach) return amount
    const c = countOf(ctx.hero)
    if (ctx.now < c.ready) return amount
    c.hits++
    ctx.hero.note('moment_of_courage', `${c.hits}/${hitsToTrigger}`)
    if (c.hits < hitsToTrigger) return amount
    c.hits = 0
    c.ready = ctx.now + procCooldown
    const blow = (ctx.hero.attack?.damage ?? 80) + duelBonus(ctx.hero)
    hurt(ctx.player, foe.entity, blow, 'Moment of Courage')
    ctx.player.heal(blow * lifesteal)
    const model = ctx.hero.look?.modelEntity
    play(courage, ctx.pawn.position, { parent: ctx.pawn.entity, ...(model !== undefined ? { follow: { 1: model } } : {}), seconds: 1.5 })
    playIf(struck, chest(foe), { parent: foe.entity, seconds: 1 })
    sound(ctx.pawn.entity, courageSound)
    ctx.hero.look?.play('legion_commander_momentofcourage_anim', 0.5, ctx.now)
    ctx.hero.say(`Courage! ${Math.round(blow)}`, 0.8)
    ctx.hero.note('moment_of_courage', `0/${hitsToTrigger}`)
    return amount
  },
  dispose(hero) {
    hero.note('moment_of_courage', undefined)
  },
}
