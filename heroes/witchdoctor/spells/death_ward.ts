// Death Ward: Witch Doctor channels for up to 8 s, raising a ward at the
// crosshair that fires a skull at the nearest enemy within 700 four times a
// second, 50 a skull.
//
// Dota's top level: 500 cast range, 8 s channel, 650 attack range, 120 a hit
// at about 4.5 hits a second (50 here, at a shooter's pace), 80 s cooldown
// (60 here). The ward is Dota's own model (witchdoctor_ward.vmdl, a prop at
// Dota scale) with witchdoctor_deathward_glow; its skulls are
// witchdoctor_ward_attack chasing the target (core/homing) and
// witchdoctor_ward_attack_explosion where they land, with Death_WardBuild,
// Ward.Attack and Ward.ProjectileImpact.
import type { WorldObject } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, playIf, type Played } from '../../../core/dotafx'
import { declare, model, sound, soundAtPoint } from '../../../core/effects'
import { homing } from '../../../core/homing'
import { dotaScale, dotaModels } from '../../../core/models.gen'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { groundPoint } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const range = 500
const seconds = 8
const reach = 700
const every = 0.25
const damage = 50
const speed = 1100
const wardModel = declare(dotaModels.witchdoctor_ward.resource)
const glow = dotaOnly('particles/units/heroes/hero_witchdoctor/witchdoctor_deathward_glow.vpcf')
const skull = dotaFx('particles/units/heroes/hero_witchdoctor/witchdoctor_ward_attack.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const blast = dotaOnly('particles/units/heroes/hero_witchdoctor/witchdoctor_ward_attack_explosion.vpcf')
const SOUND = {
  build: dotaSound('Hero_WitchDoctor.Death_WardBuild', 'Abrams.Melee.Swing', 'ult'),
  attack: dotaSound('Hero_WitchDoctor_Ward.Attack', ''),
  impact: dotaSound('Hero_WitchDoctor_Ward.ProjectileImpact', ''),
}

export const deathWard: SimpleSpell = {
  id: 'death_ward',
  name: 'Death Ward',
  short: `Channel up to ${seconds}s: a ward at the crosshair shoots the nearest enemy within ${reach}u ${Math.round(1 / every)} times a second for ${damage}.`,
  cooldown: 60,
  color: '#50c060',
  icon: dotaIcon('witch_doctor_death_ward'),
  anim: 'death_ward_anim',
  animSeconds: 0.4,
  cast(ctx) {
    const at = groundPoint(ctx, range)
    const ward: WorldObject | undefined = model({ resource: wardModel, position: at, facing: { pitch: 0, yaw: ctx.pawn.eyeAngles.yaw + 180, roll: 0 }, scale: dotaScale }, seconds + 0.5)
    const wardEntity = ward?.entity()
    const lit: Played | undefined = wardEntity !== undefined ? playIf(glow, at, { follow: { 2: wardEntity } }) : undefined
    sound(ctx.pawn.entity, SOUND.build)
    const top = { ...at, z: at.z + 90 }
    const { player, team } = ctx
    let next = ctx.now + 0.3
    ctx.hero.channel({
      id: 'death_ward',
      seconds,
      anim: 'death_ward_anim',
      tick(c) {
        if (c.now < next) return
        next += every
        const foe = inRadius(team, at, reach).sort((a, b) => Math.hypot(a.position.x - at.x, a.position.y - at.y) - Math.hypot(b.position.x - at.x, b.position.y - at.y))[0]
        if (!foe) return
        soundAtPoint(top, SOUND.attack, 1)
        homing({
          fx: skull,
          from: top,
          target: foe.entity,
          team,
          speed,
          arrive(hit, alive) {
            playIf(blast, hit, { points: { 3: hit }, seconds: 1.5 })
            if (!alive) return
            soundAtPoint(hit, SOUND.impact, 1)
            hurt(player, foe.entity, damage, 'Death Ward')
          },
        })
      },
      end() {
        ward?.remove()
        lit?.remove()
      },
    })
    return true
  },
}
