// Forge Spirit (EEQ): two fiery spirits appear beside you and shoot the
// nearest enemies for a while. They are real NPCs on your team (tinted
// troopers), driven by the mob AI in mobs/ai.ts; their hits count as yours.
// Each wears Dota's Forge Spirit model and its fire (the kind's look and
// bodyFx in mobs/kinds.ts).
import { groundAt } from '../../../core/aim'
import { fx, sized, sound } from '../../../core/effects'
import { add, flat, rotateFlat, scale, yawOf } from '../../../core/math'
import { removeUnit, spawnUnit, unitOf } from '../../../mobs/ai'
import { kinds } from '../../../mobs/kinds'
import type { InvokerSpell } from '../context'
import { DOTA, FX, SOUND } from '../fx'
import { dotaIcon } from '../../../hud/icons'

const lifetime = 30
const count = 2

export const forgeSpirit: InvokerSpell = {
  id: 'forge_spirit',
  icon: dotaIcon('invoker_forge_spirit'),
  name: 'Forge Spirit',
  short: `Summons ${count} fire spirits that shoot nearby enemies for ${lifetime}s.`,
  cooldown: 30,
  anim: 'forge_spirit',
  animSeconds: 0.6,
  color: '#ff8a3d',
  cast(ctx) {
    // Old spirits go away, as in Dota.
    for (const entity of ctx.state.spirits) {
      const old = unitOf(entity)
      if (old) removeUnit(old)
    }
    ctx.state.spirits.clear()

    const facing = flat(ctx.aim(500).dir)
    let made = 0
    for (let i = 0; i < count; i++) {
      const side = rotateFlat(facing, i === 0 ? 70 : -70)
      const at = groundAt(add(ctx.pawn.position, scale(side, 140)))
      const u = spawnUnit(kinds.forgeSpirit, ctx.team, at, {
        owner: ctx.player,
        seconds: lifetime,
        yaw: yawOf(facing),
      })
      if (!u) continue
      made++
      ctx.state.spirits.add(u.npc.entity)
      // Dota's fire on the spirit flares as it appears; the stand-in gets a pop.
      if (!DOTA.forgeAmbient) fx(FX.forgeSpawn, at, 2, sized(110))
    }
    if (made === 0) return 'The spirits could not spawn here'
    sound(ctx.pawn.entity, SOUND.forge)
    return true
  },
}
