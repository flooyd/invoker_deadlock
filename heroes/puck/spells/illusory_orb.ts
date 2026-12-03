// Illusory Orb: a slow magic orb drifts along your aim, hugging the ground and
// damaging every enemy it passes through. Press it again while the orb flies
// (Ethereal Jaunt) to teleport to the orb. Dota's top level: 1950 far at
// 750/s, 225 wide, 280 damage, 9 s cooldown.
import type { Vector } from 'modlock'

import { dotaSound, loopSound } from '../../../core/dotasound'
import { floorAt } from '../../../core/aim'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { addTicker, marker, sound, soundAtPoint } from '../../../core/effects'
import { add, flat, scale } from '../../../core/math'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { SimpleSpell, SimpleSpellContext } from '../../simple'

const distance = 1950
const speed = 750
const radius = 225
const damage = 280
const cooldown = 9
const endSound = dotaSound('Hero_Puck.Illusory_Orb.End', '')
/** hitSound: Dota's own event name has the typo. */
const hitSound = dotaSound('Hero_Puck.IIllusory_Orb_Damage', '')
const orbFx = dotaFx('particles/units/heroes/hero_puck/puck_illusory_orb.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf')
const blinkOut = dotaFx('particles/units/heroes/hero_puck/puck_illusory_orb_blink_out.vpcf', 'particles/abilities/haze/haze_invis_smoke_bomb.vpcf')

interface OrbState {
  /** at is where the orb is now; undefined when no orb flies. */
  at?: Vector
  stop(): void
}

function orbOf(ctx: SimpleSpellContext): OrbState {
  return ctx.hero.state<OrbState>('orb', () => ({ stop: () => {} }))
}

export const illusoryOrb: SimpleSpell = {
  id: 'illusory_orb',
  name: 'Illusory Orb',
  short: `Orb flies ${distance}u, ${damage} dmg to all it passes. Press again to jaunt to it.`,
  cooldown,
  manualCooldown: true,
  color: '#b48cff',
  icon: dotaIcon('puck_illusory_orb'),
  anim: 'cast1_orb_anim',
  animSeconds: 0.5,
  recast: (ctx) => orbOf(ctx).at !== undefined,
  cast(ctx) {
    const orb = orbOf(ctx)
    // Ethereal Jaunt.
    if (orb.at) {
      const to = orb.at
      play(blinkOut, ctx.pawn.position, { seconds: 2 })
      ctx.player.teleport(to, ctx.pawn.eyeAngles)
      sound(ctx.pawn.entity, dotaSound('Hero_Puck.EtherealJaunt', 'VampireBat.Blink.End'))
      orb.stop()
      return true
    }
    if (ctx.hero.cooldownLeft('illusory_orb') > 0) return `Illusory Orb: ${ctx.hero.cooldownLeft('illusory_orb').toFixed(1)}s`
    ctx.hero.startCooldown('illusory_orb', cooldown)
    const dir = flat(ctx.aim(1000).dir)
    let pos = add(ctx.pawn.position, add(scale(dir, 60), { x: 0, y: 0, z: 0 }))
    const lift = { x: 0, y: 0, z: 60 }
    const carrier = marker(add(pos, lift))
    const carrierEntity = carrier?.entity()
    const shown: Played = play(orbFx, add(pos, lift), carrierEntity !== undefined ? { follow: { 4: carrierEntity } } : {})
    // Its hum (illusory_orb_lp, 3.3 s: longer than the flight) rides the orb.
    const quiet = loopSound(carrier ?? ctx.pawn.entity, dotaSound('Hero_Puck.Illusory_Orb', 'Gigawatt.StormCloud.Bolt.Cast'))
    const hit = new Set<number>()
    const { player, team } = ctx
    let gone = 0
    let alive = true
    const stop = () => {
      if (!alive) return
      alive = false
      quiet()
      soundAtPoint(add(pos, lift), endSound)
      orb.at = undefined
      shown.remove()
      carrier?.remove()
    }
    orb.stop = stop
    orb.at = pos
    addTicker((_now, dt) => {
      if (!alive) return false
      const step = speed * dt
      gone += step
      const floor = floorAt(add(pos, scale(dir, step)), 120, 400)
      if (!floor || gone >= distance) {
        stop()
        return false
      }
      pos = floor
      orb.at = pos
      carrier?.move(add(pos, lift))
      shown.move(add(pos, lift))
      for (const t of inRadius(team, pos, radius)) {
        if (hit.has(t.entity)) continue
        hit.add(t.entity)
        hurt(player, t.entity, damage, 'Illusory Orb')
        sound(t.entity, hitSound)
      }
      return true
    })
    return true
  },
  died(hero) {
    hero.state<OrbState>('orb', () => ({ stop: () => {} })).stop()
  },
}
