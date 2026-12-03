// Mana Drain: Lion channels on the enemy in front of him for up to 5 s,
// pulling its magic into himself. The target is slowed the whole time; the
// drain breaks if it gets more than 1100 away, dies, or Lion does anything
// else.
//
// Dota's top level: 850 range, 5 s, 120 mana a second, 30% slow, +15% when
// the target has no mana left (nothing here has mana, so 45%). Mana is
// cooldowns in this mod (port-dota-ability): each second drained takes a
// second off Lion's other spells. The look is Dota's lion_spell_mana_drain
// from the target (CP0) to Lion's mouth (CP1), with Hero_Lion.ManaDrain.
import { dotaSound, repeatSound } from '../../../core/dotasound'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { slow } from '../../../core/status'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { pickTarget } from '../../common'
import type { SimpleSpell } from '../../simple'
import { lionHands } from './finger_of_death'

const range = 850
const breakAt = 1100
const seconds = 5
const slowFactor = 1 - 0.45
/** refund is the seconds taken off Lion's other cooldowns each second of drain. */
const refund = 1
const others = ['earth_spike', 'hex', 'finger_of_death'] as const
const drain = dotaFx('particles/units/heroes/hero_lion/lion_spell_mana_drain.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const drainSound = dotaSound('Hero_Lion.ManaDrain', '')
/** loopSeconds is lion_manadrain.mp3's length (4 s), played again while the drain lasts. */
const loopSeconds = 4

export const manaDrain: SimpleSpell = {
  id: 'mana_drain',
  name: 'Mana Drain',
  short: `Channel ${seconds}s on an enemy: ${Math.round((1 - slowFactor) * 100)}% slow, and each second takes ${refund}s off your other cooldowns.`,
  cooldown: 6,
  color: '#5aa0e0',
  icon: dotaIcon('lion_mana_drain'),
  anim: 'drain_anim',
  animSeconds: 0.3,
  cast(ctx) {
    const target = pickTarget(ctx, range, 12)
    if (!target) return 'No enemy to drain'
    const team = ctx.team
    // Dota draws the drain into his mouth; his hand if the model has no mouth point.
    const lion = lionHands(ctx.hero).entity(2) ?? ctx.pawn.entity
    let shown: Played | undefined = play(drain, target.position, { parent: target.entity, follow: { 1: lion } })
    const quiet = repeatSound(ctx.pawn.entity, drainSound, loopSeconds)
    let nextRefund = ctx.now + 1
    ctx.hero.channel({
      id: 'mana_drain',
      seconds,
      anim: 'drain_anim',
      tick(c) {
        const t = findTarget(team, target.entity)
        if (!t || Math.hypot(t.position.x - c.pawn.position.x, t.position.y - c.pawn.position.y) > breakAt) {
          c.hero.stopChannel(false)
          return
        }
        slow(t.entity, 0.3, slowFactor)
        if (c.now < nextRefund) return
        nextRefund += 1
        for (const id of others) {
          const left = c.hero.cooldownLeft(id)
          if (left > 0) c.hero.startCooldown(id, Math.max(0, left - refund))
        }
      },
      end() {
        shown?.remove()
        shown = undefined
        quiet()
      },
    })
    return true
  },
}
