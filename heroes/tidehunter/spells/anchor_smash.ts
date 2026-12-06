// Anchor Smash: Tidehunter swings his anchor around him. Every enemy within
// 375 takes his attack's damage plus 200, and for 6 s its attacks deal 40%
// less (to anyone).
//
// Dota's top level: radius his attack range (150) + 225, 0.4 s cast point,
// +200 attack damage, -40% attack damage for 6 s, 4 s cooldown (kept). The
// smash is an attack in Dota (it can't miss and ignores the attack modifier
// effects), dealt here as one spell hit of his attack's damage + 200. The
// weakening is a hit filter (core/hits.ts) on the mod's own attacks (unit
// blows, AI heroes, Roshan) whoever they hit, and Tidehunter's `incoming`
// for Deadlock's own hits on him (troopers, guns). The look is Dota's
// tidehunter_anchor_hero (CP2.x the radius: its ripples and wake scale by
// it), with Hero_Tidehunter.AnchorSmash.
import { after } from 'modlock'

import { now } from '../../../core/clock'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { addHitFilter } from '../../../core/hits'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const radius = 375
const bonus = 200
const castPoint = 0.4
const seconds = 6
/** weaken is what a smashed unit's attacks still deal. */
const weaken = 0.6
const smash = dotaFx('particles/units/heroes/hero_tidehunter/tidehunter_anchor_hero.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const SOUND = {
  smash: dotaSound('Hero_Tidehunter.AnchorSmash', 'Abrams.Melee.Swing'),
}

/** smashed are the units whose attacks are weakened, until when. */
const smashed = new Map<number, number>()

/** isSmashed says whether this unit's attacks are weakened now. */
function isSmashed(attacker: number, t: number): boolean {
  const until = smashed.get(attacker)
  if (until === undefined) return false
  if (t < until) return true
  smashed.delete(attacker)
  return false
}

// A smashed unit's attacks deal less, whoever they hit.
addHitFilter((_victim, amount, attacker, kind) =>
  kind === 'attack' && attacker !== undefined && isSmashed(attacker, now()) ? amount * weaken : amount,
)

export const anchorSmash: SimpleSpell = {
  id: 'anchor_smash',
  name: 'Anchor Smash',
  short: `Smash everything within ${radius}u: your attack +${bonus} dmg, and their attacks deal ${Math.round((1 - weaken) * 100)}% less for ${seconds}s.`,
  cooldown: 4,
  color: '#6f9fbf',
  icon: dotaIcon('tidehunter_anchor_smash'),
  anim: 'anchor_smash_anim',
  animSeconds: 0.77,
  cast(ctx) {
    const { player, team, pawn, hero } = ctx
    sound(pawn.entity, SOUND.smash)
    after(castPoint, () => {
      const me = player.pawn()
      if (!me || me.entity !== pawn.entity) return
      const at = me.position
      play(smash, at, { parent: me.entity, points: { 2: { x: radius, y: radius, z: radius } }, seconds: 2 })
      const blow = (hero.attack?.damage ?? 50) + bonus
      const until = now() + seconds
      for (const t of inRadius(team, at, radius)) {
        hurt(player, t.entity, blow, 'Anchor Smash')
        smashed.set(t.entity, until)
      }
    })
    return true
  },
  // Deadlock's own hits on him (troopers, guns) from a smashed unit.
  incoming(amount, hit, ctx) {
    return hit.attacker !== 0 && isSmashed(hit.attacker, ctx.now) ? amount * weaken : amount
  },
}
