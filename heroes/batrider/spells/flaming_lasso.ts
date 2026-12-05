// Flaming Lasso: Batrider lassoes the enemy next to him and drags it behind
// him for 3.25 s; it can't move, attack or cast, and takes 375 over the
// drag.
//
// Dota's top level: 200 range (275 here), 3.25 s, 375 total damage, 60 s
// cooldown (45 here). A mob is hauled along 150 behind him (`push`); a hero
// can't be moved by the mod, so it is held where it is. The look is Dota's
// batrider_flaming_lasso from his hand to the target (CP1 the target), with
// FlamingLasso.Cast, .Loop and .End.
import { dotaSound, loopSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { addTicker, sound } from '../../../core/effects'
import { add, flat, scale, sub } from '../../../core/math'
import { push, stun } from '../../../core/status'
import { findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { pickTarget } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'
import { napalmBonus } from './sticky_napalm'

const range = 275
const seconds = 3.25
const total = 375
const behind = 150
const rope = dotaFx('particles/units/heroes/hero_batrider/batrider_flaming_lasso.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Batrider.FlamingLasso.Cast', 'Abrams.Melee.Swing', 'ult'),
  loop: dotaSound('Hero_Batrider.FlamingLasso.Loop', ''),
  end: dotaSound('Hero_Batrider.FlamingLasso.End', ''),
}

export const flamingLasso: SimpleSpell = {
  id: 'flaming_lasso',
  name: 'Flaming Lasso',
  short: `Lasso the enemy next to you for ${seconds}s: dragged behind you, helpless, ${total} damage over the drag.`,
  cooldown: 45,
  color: '#ff3c00',
  icon: dotaIcon('batrider_flaming_lasso'),
  anim: 'lasso_start_anim',
  animSeconds: 0.4,
  cast(ctx) {
    const target = pickTarget(ctx, range, 25)
    if (!target) return 'No one close enough to lasso'
    const shown = play(rope, ctx.pawn.position, { parent: ctx.pawn.entity, follow: { 1: target.entity }, seconds })
    sound(ctx.pawn.entity, SOUND.cast)
    const quiet = loopSound(target.entity, SOUND.loop)
    const { player, team } = ctx
    const until = ctx.now + seconds
    let next = ctx.now + 0.5
    const first = napalmBonus(target.entity)
    if (first > 0) hurt(player, target.entity, first, 'Flaming Lasso (napalm)')
    addTicker((t) => {
      const u = findTarget(team, target.entity)
      const me = player.pawn()
      // Batrider's death breaks the lasso, as in Dota.
      if (!u || !me || me.health <= 0 || t >= until) {
        shown.remove()
        quiet()
        if (u) sound(u.entity, SOUND.end)
        return false
      }
      stun(u.entity, 0.2)
      if (u.kind === 'mob') {
        // Hauled to a spot behind him, wherever he goes.
        const back = add(me.position, scale(flat({ x: -Math.cos((me.eyeAngles.yaw * Math.PI) / 180), y: -Math.sin((me.eyeAngles.yaw * Math.PI) / 180), z: 0 }), behind))
        const gap = sub(back, u.position)
        push(u.entity, scale({ x: gap.x, y: gap.y, z: 0 }, 6), 0.1)
      }
      if (t < next) return true
      next += 0.5
      hurt(player, u.entity, (total / seconds) * 0.5, 'Flaming Lasso')
      return true
    })
    return true
  },
}
