// Sprout: a ring of trees bursts from the ground around the crosshair (or the
// enemy under it), walling it in. The trees are solid, so heroes can't walk
// out; mobs inside are rooted for as long as the trees stand. Nature's Call
// turns these trees into treants (heroes/furion/spells/nature_s_call.ts).
// Dota's top level: 850 range, 4 s, 280 damage to enemies within 275 as the
// trees burst up, 8 s cooldown. The trees are Dota's own oak (tree_oak_01,
// compiled because Teleportation's particle draws it), at Dota models' scale.
import { dotaSound } from '../../../core/dotasound'
import { groundAt } from '../../../core/aim'
import { dotaFx, play } from '../../../core/dotafx'
import { dotaScale } from '../../../core/models.gen'
import { hurt } from '../../spell'
import { declare, model, sound } from '../../../core/effects'
import { add, rotateFlat, scale } from '../../../core/math'
import { root } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { groundPoint, pickTarget } from '../../common'
import type { SimpleSpell } from '../../simple'
import type { WorldObject } from 'modlock'

const range = 850
/** ringRadius is how far the trees stand from the centre. */
const ringRadius = 150
const trees = 8
const seconds = 4
const tree = declare('models/props_tree/tree_oak_01.vmdl')
/** treeScale: Dota models are drawn at dotaScale in Deadlock. */
const treeScale = dotaScale
const damage = 280
const damageRadius = 275
const burst = dotaFx('particles/units/heroes/hero_furion/furion_sprout.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')

/** Grove is one ring of sprouted trees, which Nature's Call can consume. */
export interface Grove {
  readonly center: { x: number; y: number; z: number }
  readonly until: number
  readonly trees: WorldObject[]
}

/** groves are the sprouted rings standing now, by player slot. */
export const groves = new Map<number, Grove[]>()

export const sprout: SimpleSpell = {
  id: 'sprout',
  name: 'Sprout',
  short: `A ring of ${trees} trees traps the target for ${seconds}s.`,
  cooldown: 8,
  color: '#7fd36b',
  icon: dotaIcon('furion_sprout'),
  anim: 'cast_sprout',
  animSeconds: 0.7,
  cast(ctx) {
    const target = pickTarget(ctx, range, 6)
    const center = target ? groundAt(target.position) : groundPoint(ctx, range)
    const placed: WorldObject[] = []
    for (let i = 0; i < trees; i++) {
      const at = groundAt(add(center, scale(rotateFlat({ x: 1, y: 0, z: 0 }, (360 / trees) * i), ringRadius)))
      const t = model({ resource: tree, position: at, facing: { pitch: 0, yaw: i * 47, roll: 0 }, scale: treeScale, solid: true }, seconds)
      if (t) placed.push(t)
      play(burst, at, { seconds: 2 })
    }
    if (placed.length === 0) return 'The trees could not grow here'
    for (const t of inRadius(ctx.team, center, damageRadius)) hurt(ctx.player, t.entity, damage, 'Sprout')
    for (const t of inRadius(ctx.team, center, ringRadius - 10)) root(t.entity, seconds)
    const list = groves.get(ctx.player.slot) ?? []
    const now = ctx.now
    groves.set(ctx.player.slot, [...list.filter((g) => g.until > now), { center, until: now + seconds, trees: placed }])
    sound(ctx.pawn.entity, dotaSound('Hero_Furion.Sprout', 'Bookworm.AOEMagic.Root.Proc'))
    return true
  },
}
