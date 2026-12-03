// Duel: Legion Commander calls out the enemy in front of her. For 5 s the two
// are bound in a ring: neither can walk away, the foe can't cast, and a unit
// can only fight her. If the foe dies before the Duel ends, she wins: her
// attacks deal +40 damage for good (shown under the slot), stacking with each
// Duel won.
//
// Dota's top level: 5 s, 200 range (she steps in to sword's reach here), 50 s
// cooldown, +30 damage a win (her swings deal 1.5x Dota's here, so 40). The
// look is Dota's: legion_duel_ring between them, legion_commander_duel_buff on
// both, legion_commander_duel_victory and Duel.Victory when she wins. Hold
// Fire to fight: her own sword still decides the Duel.
import type { Vector } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { add, flat, scale, sub } from '../../../core/math'
import { endTaunt, root, silence, taunt } from '../../../core/status'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { pickTarget, vitals } from '../../common'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const range = 350
const seconds = 5
const bonusPerWin = 40
/** step is how close she stands to her foe once the Duel starts. */
const step = 140
const ring = dotaFx('particles/units/heroes/hero_legion_commander/legion_duel_ring.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const buff = dotaOnly('particles/units/heroes/hero_legion_commander/legion_commander_duel_buff.vpcf')
const victory = dotaOnly('particles/units/heroes/hero_legion_commander/legion_commander_duel_victory.vpcf')
const SOUND = {
  cast: dotaSound('Hero_LegionCommander.Duel.Cast', '', 'ult'),
  duel: dotaSound('Hero_LegionCommander.Duel', 'Abrams.Melee.Swing', 'ult'),
  victory: dotaSound('Hero_LegionCommander.Duel.Victory', '', 'ult'),
}

interface DuelState {
  /** bonus is the damage her Duels have won. */
  bonus: number
  foe?: number
  until: number
  shown: Played[]
}

function duelOf(hero: HeroRuntime): DuelState {
  return hero.state<DuelState>('duel', () => ({ bonus: 0, until: 0, shown: [] }))
}

/** duelBonus is the attack damage Legion Commander has won in Duels. */
export function duelBonus(hero: HeroRuntime): number {
  return duelOf(hero).bonus
}

function end(hero: HeroRuntime): void {
  const d = duelOf(hero)
  for (const p of d.shown) p.remove()
  d.shown = []
  if (d.foe !== undefined) endTaunt(d.foe)
  d.foe = undefined
  d.until = 0
  hero.note('duel', d.bonus > 0 ? `+${d.bonus} dmg` : undefined)
}

export const duel: SimpleSpell = {
  id: 'duel',
  name: 'Duel',
  short: `Bind the enemy in front for ${seconds}s (no escape, no spells); win and gain +${bonusPerWin} attack damage for good.`,
  cooldown: 50,
  color: '#c8402f',
  icon: dotaIcon('legion_commander_duel'),
  anim: 'legion_commander_duel_anim',
  animSeconds: 0.6,
  cast(ctx) {
    const foe = pickTarget(ctx, range, 25)
    if (!foe) return 'No one in reach to Duel'
    end(ctx.hero)
    // She steps up to sword's reach.
    const gap = sub(ctx.pawn.position, foe.position)
    const len = Math.hypot(gap.x, gap.y)
    if (len > step + 20) {
      const spot: Vector = add(foe.position, scale(flat(gap), step))
      ctx.player.teleport({ ...spot, z: ctx.pawn.position.z }, ctx.pawn.eyeAngles)
    }
    const d = duelOf(ctx.hero)
    d.foe = foe.entity
    d.until = ctx.now + seconds
    root(foe.entity, seconds)
    root(ctx.pawn.entity, seconds)
    silence(foe.entity, seconds)
    taunt(foe.entity, ctx.pawn.entity, seconds)
    const mid = { x: (ctx.pawn.position.x + foe.position.x) / 2, y: (ctx.pawn.position.y + foe.position.y) / 2, z: foe.position.z }
    d.shown.push(play(ring, mid, { seconds }))
    for (const e of [ctx.pawn.entity, foe.entity]) {
      const p = playIf(buff, foe.position, { parent: e, seconds })
      if (p) d.shown.push(p)
    }
    sound(ctx.pawn.entity, SOUND.cast)
    sound(foe.entity, SOUND.duel)
    ctx.hero.say('Duel!', 1.2)
    return true
  },
  frame(ctx) {
    const d = duelOf(ctx.hero)
    if (d.foe === undefined) return
    const foe = d.foe
    if (!findTarget(ctx.team, foe)) {
      const v = vitals(foe)
      if (!v || v.health <= 0) {
        // The foe fell: she wins.
        d.bonus += bonusPerWin
        playIf(victory, ctx.pawn.position, { parent: ctx.pawn.entity, seconds: 3 })
        sound(ctx.pawn.entity, SOUND.victory)
        ctx.hero.look?.play('legion_commander_duel_kill_anim', 1.2, ctx.now)
        ctx.hero.say(`Duel won! +${d.bonus} damage`, 3)
      }
      return end(ctx.hero)
    }
    if (ctx.now >= d.until) return end(ctx.hero)
    ctx.hero.note('duel', `${Math.ceil(d.until - ctx.now)}s`)
  },
  modifyAttack(amount, _target, ctx) {
    return amount + duelOf(ctx.hero).bonus
  },
  died(hero) {
    end(hero)
  },
  dispose(hero) {
    const d = duelOf(hero)
    end(hero)
    hero.note('duel', d.bonus > 0 ? `+${d.bonus} dmg` : undefined)
  },
}
