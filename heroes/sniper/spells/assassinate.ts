// Assassinate: Sniper marks the enemy under the crosshair (a crosshair hangs
// over it, for everyone to see) and takes aim while standing still. Then he
// fires a devastating shot that flies at the target and mini-stuns it.
// Casting anything else, or dying, breaks the aim. Dota's top level: 2 s to
// aim, 500 damage, a 2500/s bullet (it hums in flight:
// AssassinateProjectile), 10 s cooldown.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { addTicker, marker, sound } from '../../../core/effects'
import { add, distance, normalize3, scale, sub } from '../../../core/math'
import { stun } from '../../../core/status'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import { chest, handOf, pickTarget } from '../../common'
import type { SimpleSpell } from '../../simple'

const range = 6000
const aimSeconds = 2
const damage = 500
const ministun = 0.4
const speed = 2500
const crosshair = dotaFx('particles/units/heroes/hero_sniper/sniper_crosshair.vpcf', 'particles/abilities/pocket/pocket_satchel_ring_telegraph.vpcf')
const bullet = dotaFx('particles/units/heroes/hero_sniper/sniper_assassinate.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const impact = dotaFx('particles/units/heroes/hero_sniper/sniper_assassinate_impact_sparks.vpcf', 'particles/abilities/heavy_barrage_explode.vpcf')

export const assassinate: SimpleSpell = {
  id: 'assassinate',
  name: 'Assassinate',
  short: `Aim ${aimSeconds}s at the enemy under the crosshair, then ${damage} dmg and a mini-stun.`,
  cooldown: 10,
  color: '#ff6040',
  icon: dotaIcon('sniper_assassinate'),
  cast(ctx) {
    const target = pickTarget(ctx, range, 4)
    if (!target) return 'No enemy under the crosshair to Assassinate'
    const { player, team } = ctx
    let mark: Played | undefined = play(crosshair, { ...target.position, z: target.position.z + 120 }, { parent: target.entity })
    sound(ctx.pawn.entity, dotaSound('Ability.AssassinateLoad', 'Hornet.Assassinate.Cast', 'ult'))
    ctx.hero.channel({
      id: 'assassinate',
      seconds: aimSeconds,
      anim: 'MGC_assassinate_anim',
      end(c, completed) {
        mark?.remove()
        mark = undefined
        if (!completed) {
          ctx.hero.say('Assassinate interrupted', 1.5)
          return
        }
        const t = findTarget(team, target.entity)
        const pawn = player.pawn()
        if (!t || !pawn || !c) return
        // The shot: a marker flies to the target; the bullet chases it (CP1)
        // at CP2.x, leaving its trail from the barrel (CP9).
        const from = handOf(c)
        const head = marker(from)
        const headEntity = head?.entity()
        const shot = play(bullet, from, {
          points: { 2: { x: speed * 1.2, y: 0, z: 0 } },
          ...(headEntity !== undefined ? { follow: { 1: headEntity, 9: pawn.entity } } : {}),
        })
        sound(pawn.entity, dotaSound('Ability.Assassinate', 'Hornet.Assassinate.Charge.Complete', 'ult'))
        if (headEntity !== undefined) sound(headEntity, dotaSound('Hero_Sniper.AssassinateProjectile', ''))
        let pos = from
        addTicker((_now, dt) => {
          const now = findTarget(team, target.entity)
          const goal = now ? chest(now) : chest(t)
          const left = distance(pos, goal)
          if (left <= speed * dt + 20) {
            head?.move(goal)
            if (now) {
              hurt(player, now.entity, damage, 'Assassinate')
              stun(now.entity, ministun)
              sound(now.entity, dotaSound('Hero_Sniper.AssassinateDamage', 'Hornet.Assassinate.Impact'))
            }
            play(impact, goal, { points: { 1: goal }, seconds: 2 })
            shot.remove()
            head?.remove()
            return false
          }
          pos = add(pos, scale(normalize3(sub(goal, pos)), speed * dt))
          head?.move(pos)
          return true
        })
      },
    })
    return true
  },
}
