// Shadow Realm: Dark Willow slips into the shadows for 5 s. Enemies lose
// sight of her and attacks can't touch her; her next attack out of it ends
// the realm and deals up to 360 bonus damage, more the longer she waited
// (the most after 3 s).
//
// Dota's top level: no cast point, 5 s, untargetable, +600 attack range,
// 360 bonus magical damage at 3 s (scaled from 0), 15 s cooldown (the same
// here). "Untargetable" is mapped: invisible to enemies (Deadlock's
// MODIFIER_STATE_INVISIBLE_TO_ENEMY, so the AI and troopers lose her) and
// every attack on her deals nothing (the mod's hit filter and her
// `incoming` for Deadlock's guns); area spells still hurt her, as in Dota.
// A shooter's attack already reaches far, so the range is dropped. The look
// is Dota's dark_willow_shadow_realm on her while it lasts and
// dark_willow_shadow_attack_explosion on the struck (CP3 the unit), with
// Shadow_Realm, Shadow_Realm.Attack and Shadow_Realm.Damage.
import { holdModifierState } from 'modlock'

import { now } from '../../../core/clock'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { addHitFilter } from '../../../core/hits'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const seconds = 5
const maxDamage = 360
const fullAfter = 3
const shroud = dotaFx('particles/units/heroes/hero_dark_willow/dark_willow_shadow_realm.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const burst = dotaOnly('particles/units/heroes/hero_dark_willow/dark_willow_shadow_attack_explosion.vpcf')
const SOUND = {
  enter: dotaSound('Hero_DarkWillow.Shadow_Realm', 'Abrams.Melee.Swing'),
  attack: dotaSound('Hero_DarkWillow.Shadow_Realm.Attack', ''),
  damage: dotaSound('Hero_DarkWillow.Shadow_Realm.Damage', 'Damage.Send.Crit'),
}

interface Realm {
  /** entity is her pawn while in the realm. */
  entity?: number
  from: number
  until: number
  look?: Played
}

/** hidden are the pawns in a Shadow Realm now, until when: attacks on them deal nothing. */
const hidden = new Map<number, number>()

addHitFilter((victim, amount, _attacker, kind) => (kind === 'attack' && now() < (hidden.get(victim) ?? 0) ? 0 : amount))

function realmOf(hero: HeroRuntime): Realm {
  return hero.state<Realm>('shadow_realm', () => ({ from: 0, until: 0 }))
}

function leave(hero: HeroRuntime): void {
  const r = realmOf(hero)
  if (r.until === 0) return
  if (r.entity !== undefined) {
    holdModifierState(r.entity, 'MODIFIER_STATE_INVISIBLE_TO_ENEMY', false)
    hidden.delete(r.entity)
  }
  r.look?.remove()
  r.look = undefined
  r.entity = undefined
  r.until = 0
  hero.note('shadow_realm', undefined)
}

export const shadowRealm: SimpleSpell = {
  id: 'shadow_realm',
  name: 'Shadow Realm',
  short: `${seconds}s in the shadows: unseen, attacks can't touch you; your next attack ends it for up to ${maxDamage} bonus (full after ${fullAfter}s).`,
  cooldown: 15,
  color: '#3d2a66',
  icon: dotaIcon('dark_willow_shadow_realm'),
  anim: 'cast2_shadow_realm_temp',
  animSeconds: 0.4,
  cast(ctx) {
    leave(ctx.hero)
    const r = realmOf(ctx.hero)
    r.from = ctx.now
    r.until = ctx.now + seconds
    r.entity = ctx.pawn.entity
    holdModifierState(r.entity, 'MODIFIER_STATE_INVISIBLE_TO_ENEMY', true)
    hidden.set(r.entity, r.until)
    r.look = play(shroud, ctx.pawn.position, { parent: ctx.pawn.entity })
    sound(ctx.pawn.entity, SOUND.enter)
    return true
  },
  modifyAttack(amount, target, ctx) {
    const r = realmOf(ctx.hero)
    if (r.until === 0 || ctx.now >= r.until) return amount
    const bonus = maxDamage * Math.min(1, (ctx.now - r.from) / fullAfter)
    leave(ctx.hero)
    sound(ctx.pawn.entity, SOUND.attack)
    sound(target.entity, SOUND.damage)
    playIf(burst, target.position, { parent: target.entity, points: { 3: target.position }, seconds: 1.5 })
    // Dota's bonus is magical: a spell hit of its own.
    if (bonus >= 1) hurt(ctx.player, target.entity, bonus, 'Shadow Realm')
    return amount
  },
  incoming(amount, hit, ctx) {
    const r = realmOf(ctx.hero)
    return r.until > 0 && ctx.now < r.until && hit.attacker !== 0 && hit.attacker !== ctx.pawn.entity ? 0 : amount
  },
  frame(ctx) {
    const r = realmOf(ctx.hero)
    if (r.until === 0) return
    if (ctx.now >= r.until) return leave(ctx.hero)
    const charge = Math.min(1, (ctx.now - r.from) / fullAfter)
    ctx.hero.note('shadow_realm', `${Math.round(maxDamage * charge)} ${Math.ceil(r.until - ctx.now)}s`)
  },
  died(hero) {
    leave(hero)
  },
  dispose(hero) {
    leave(hero)
  },
}
