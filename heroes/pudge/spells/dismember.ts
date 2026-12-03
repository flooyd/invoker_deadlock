// Dismember: Pudge grabs the enemy in front of him and eats at it while he
// channels: it can't move or act, takes damage with each bite, and Pudge
// heals as much. Casting anything else, or dying, lets go.
//
// Dota's top level: 2.75 s, 6 bites of 120 + 70% of his Strength (about 97
// at level 25, so 188 a bite), 20 s cooldown, and the victim is pulled in at
// 75 units a second until it is 125 away. Each bite plays Dota's blood sound
// (Hero_Pudge.Dismember, three variants); the grab plays his swings.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { normalize3, scale, sub } from '../../../core/math'
import { push, stun } from '../../../core/status'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import { pickTarget } from '../../common'
import type { SimpleSpell } from '../../simple'

const range = 300
const seconds = 2.75
const bites = 6
const bite = Math.round(120 + 0.7 * 97)
const every = seconds / bites
const pullSpeed = 75
const pullUntil = 125
const gore = dotaFx('particles/units/heroes/hero_pudge/pudge_dismember.vpcf', 'particles/abilities/melee/melee_impact_heavy.vpcf')
const biteSound = dotaSound('Hero_Pudge.Dismember', 'Viper.HookBlade.Impact', 'ult')
const grabSound = dotaSound('Hero_Pudge.DismemberSwings', '')

export const dismember: SimpleSpell = {
  id: 'dismember',
  name: 'Dismember',
  short: `Channel ${seconds}s on the enemy in front: ${bites} bites of ${bite}, you heal as much.`,
  cooldown: 20,
  color: '#a8323a',
  icon: dotaIcon('pudge_dismember'),
  anim: 'pudge_dismember_start',
  animSeconds: 0.3,
  cast(ctx) {
    const target = pickTarget(ctx, range, 30)
    if (!target) return 'Nothing in reach to Dismember'
    const { player, team } = ctx
    let next = ctx.now + every
    let shown: Played | undefined = play(gore, target.position, { parent: target.entity })
    sound(ctx.pawn.entity, grabSound)
    stun(target.entity, every + 0.1)
    ctx.hero.channel({
      id: 'dismember',
      seconds,
      anim: 'pudge_dismember_mid_anim',
      tick(c) {
        const t = findTarget(team, target.entity)
        if (!t) {
          c.hero.stopChannel(true)
          return
        }
        // Drawn in toward Pudge, as in Dota.
        const pull = sub(c.pawn.position, t.position)
        if (t.kind === 'mob' && Math.hypot(pull.x, pull.y) > pullUntil) push(t.entity, scale(normalize3({ ...pull, z: 0 }), pullSpeed), 0.1)
        stun(t.entity, 0.2)
        if (c.now < next) return
        next += every
        hurt(player, t.entity, bite, 'Dismember')
        player.heal(bite)
        sound(t.entity, biteSound)
      },
      end() {
        shown?.remove()
        shown = undefined
      },
    })
    return true
  },
}
