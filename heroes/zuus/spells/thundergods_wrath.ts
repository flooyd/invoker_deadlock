// Thundergod's Wrath: Zeus raises his hands and lightning strikes every living
// enemy hero, wherever it is: 575 damage each, plus Static Field.
//
// Dota's top level: no target, global, 0.4 s cast point, 575 damage to every
// enemy hero, True Sight around each for 3 s, 130 s cooldown (60 here, as the
// mod's other ultimates). Only heroes are struck, as in Dota: the players'
// heroes and the AI heroes (/enemies, the rematch), not mobs, troopers or
// Roshan. With no enemy hero alive it doesn't cast and keeps its cooldown.
// True Sight has no meaning here. The look is Dota's:
// zuus_thundergods_wrath_start on Zeus (a bolt between his hands, CP1 and
// CP2), then zuus_thundergods_wrath from the sky onto each hero (as Lightning
// Bolt's: CP0 at the unit, CP1 above it), with GodsWrath.PreCast,
// GodsWrath on Zeus and GodsWrath.Target on each hero.
import { after } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, playIf } from '../../../core/dotafx'
import { sound, soundAtPoint } from '../../../core/effects'
import { add, flat, scale } from '../../../core/math'
import { enemiesOf, findTarget } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { chest } from '../../common'
import type { SimpleSpell } from '../../simple'
import { zap } from '../static_field'
import { strikeFromSky } from './lightning_bolt'

const damage = 575
const castPoint = 0.4
const wrath = dotaFx('particles/units/heroes/hero_zuus/zuus_thundergods_wrath.vpcf', 'particles/abilities/gigawatt/gigawatt_storm_cloud_ground_bolt_endcap.vpcf')
const raise = dotaOnly('particles/units/heroes/hero_zuus/zuus_thundergods_wrath_start.vpcf')
const SOUND = {
  precast: dotaSound('Hero_Zuus.GodsWrath.PreCast', 'Gigawatt.StormCloud.Bolt.Cast', 'ult'),
  cast: dotaSound('Hero_Zuus.GodsWrath', '', 'ult'),
  target: dotaSound('Hero_Zuus.GodsWrath.Target', 'Gigawatt.StormCloud.Bolt.Detonate', 'ult'),
}

export const thundergodsWrath: SimpleSpell = {
  id: 'thundergods_wrath',
  name: "Thundergod's Wrath",
  short: `Lightning strikes every living enemy hero, anywhere: ${damage} dmg each.`,
  cooldown: 60,
  color: '#ffb02e',
  icon: dotaIcon('zuus_thundergods_wrath'),
  anim: 'zuus_cast4',
  animSeconds: 0.7,
  cast(ctx) {
    const heroes = enemiesOf(ctx.team).filter((t) => t.kind === 'hero')
    if (heroes.length === 0) return 'No enemy hero to strike'
    const { player, team } = ctx
    // His hands, about: either side of his chest, a little forward.
    const f = flat(ctx.aim(100).dir)
    const side = { x: -f.y, y: f.x, z: 0 }
    const mid = add(chest(ctx.pawn, 80), scale(f, 20))
    playIf(raise, ctx.pawn.position, { points: { 1: add(mid, scale(side, 30)), 2: add(mid, scale(side, -30)) }, seconds: 1.5 })
    sound(ctx.pawn.entity, SOUND.precast)
    const self = ctx.pawn.entity
    after(castPoint, () => {
      sound(self, SOUND.cast)
      for (const h of heroes) {
        const t = findTarget(team, h.entity)
        if (!t) continue
        strikeFromSky(wrath, t.position)
        soundAtPoint(chest(t), SOUND.target, 3)
        zap(player, t, damage, "Thundergod's Wrath")
      }
    })
    return true
  },
}
