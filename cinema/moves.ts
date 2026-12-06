// What each hero casts in an epic battle (cinema/epic.ts): two of its
// spells and a finisher (its ultimate, or its most final-looking blow). Each
// move plays the same Dota particles, control points and sounds as the
// hero's real spell (heroes/<id>/spells/), on the battle's puppets instead of
// players: no damage, only the look, the sound and the heroes' reactions.
//
// Paths are written out (dotaFx needs a literal path: scripts/particles.mjs
// --code finds them in the code); every one is already used by a spell, so
// nothing new needs compiling.
import type { Vector } from 'modlock'

import { dotaFx, dotaOnly } from '../core/dotafx'
import { dotaSound, loopSound } from '../core/dotasound'
import { declare } from '../core/effects'
import { add, distance, flat, rotateFlat, scale, sub, yawOf } from '../core/math'
import { dotaModels } from '../core/models.gen'
import { playLoop } from '../core/puppet'
import { DOTA, SOUND as INVOKER } from '../heroes/invoker/fx'
import type { Act, Fighter, Move } from './battle'

/** Kit is a hero's battle moves: two spells, then the finisher. */
export interface Kit {
  readonly spells: readonly [Move, Move]
  readonly finisher: Move
}

const up = (v: Vector, z: number): Vector => ({ ...v, z: v.z + z })
const radius = (r: number): Vector => ({ x: r, y: r, z: r })
const x = (n: number): Vector => ({ x: n, y: 0, z: 0 })
/** toward is the level direction from a to b. */
const toward = (a: Fighter, b: Fighter): Vector => flat(sub(b.pos, a.pos))
/** near is a point on the floor a random distance (up to r) from f. */
const near = (f: Fighter, r: number): Vector => {
  const a = Math.random() * Math.PI * 2
  const d = Math.random() * r
  return { x: f.pos.x + Math.cos(a) * d, y: f.pos.y + Math.sin(a) * d, z: f.pos.z }
}
/** attackAnim is a hero's own attack sequence n (for blows that are attacks). */
const attackAnim = (model: string, n = 0): string | undefined => (dotaModels as Record<string, { attacks?: readonly string[] }>)[model]?.attacks?.[n]

// ---------------------------------------------------------------- Invoker
const invoker: Kit = {
  spells: [
    {
      spell: 'cold_snap',
      anim: 'cold_snap',
      lands: 0.3,
      run(a) {
        const snap = () => {
          a.fx(DOTA.coldSnap, a.foe.chest(), { parent: a.foe.entity, points: { 1: a.me.chest() }, seconds: 2 })
          a.sound(a.foe.entity, INVOKER.coldSnap)
        }
        a.later(0.25, () => {
          snap()
          a.battle.hit(a.foe, a.me.pos, { stun: 0.8 })
        })
        a.later(1.25, () => {
          snap()
          a.sound(a.foe.entity, INVOKER.coldProc)
          a.battle.hit(a.foe, a.me.pos, { stun: 0.5 })
        })
      },
    },
    {
      spell: 'sun_strike',
      anim: 'sun_strike',
      lands: 1.3,
      run(a) {
        const at = a.foe.pos
        a.fx(DOTA.sunWarn, at, { points: { 1: x(175) }, seconds: 1.3 })
        a.soundAt(at, INVOKER.sunCast)
        a.later(1.3, () => {
          a.fx(DOTA.sunStrike, at, { points: { 1: x(175) }, seconds: 5 })
          a.soundAt(at, INVOKER.sunBlast)
          if (distance(a.foe.pos, at) < 200) a.battle.hit(a.foe, at, { stun: 0.4 })
        })
      },
    },
  ],
  finisher: {
    spell: 'chaos_meteor',
    anim: 'chaos_meteor',
    lands: 0.9,
    run(a) {
      const land = a.foe.pos
      const dir = toward(a.me, a.foe)
      const sky = add(add(land, scale(dir, -450)), { x: 0, y: 0, z: 800 })
      a.fx(DOTA.meteorFly, sky, { points: { 1: land, 2: x(0.9) }, seconds: 1.1 })
      a.sound(a.me.entity, INVOKER.meteorCast)
      a.later(0.9, () => {
        a.fx(DOTA.meteor, land, { points: { 1: scale(dir, 380) }, seconds: 2.6 })
        a.soundAt(land, INVOKER.meteorImpact)
        a.fx(DOTA.meteorBurn, a.foe.pos, { parent: a.foe.entity, seconds: 3 })
        a.battle.hit(a.foe, a.me.pos, { lift: { height: 50, seconds: 0.5 } })
      })
    },
  },
}

// ---------------------------------------------------------------- Juggernaut
const jugg = {
  spin: dotaFx('particles/units/heroes/hero_juggernaut/juggernaut_blade_fury.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf'),
  cut: dotaFx('particles/units/heroes/hero_juggernaut/juggernaut_blade_fury_tgt.vpcf', 'particles/abilities/melee/melee_impact_heavy.vpcf'),
  crit: dotaFx('particles/units/heroes/hero_juggernaut/juggernaut_crit_tgt.vpcf', 'particles/abilities/melee/melee_impact_heavy.vpcf'),
  trail: dotaFx('particles/units/heroes/hero_juggernaut/juggernaut_omni_slash_trail.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf'),
  slash: dotaFx('particles/units/heroes/hero_juggernaut/juggernaut_omni_slash_tgt.vpcf', 'particles/abilities/melee/melee_impact_heavy.vpcf'),
  end: dotaFx('particles/units/heroes/hero_juggernaut/juggernaut_omni_end.vpcf', 'particles/abilities/heavy_barrage_explode.vpcf'),
  furyStart: dotaSound('Hero_Juggernaut.BladeFuryStart', 'MoKrill.Burrow.Spin'),
  furyStop: dotaSound('Hero_Juggernaut.BladeFuryStop', 'MoKrill.Burrow.Spin.End'),
  furyHit: dotaSound('Hero_Juggernaut.BladeFury.Impact', 'Shiv.Dash.HitEnemy'),
  critSound: dotaSound('Hero_Juggernaut.BladeDance', 'Damage.Send.Crit'),
  omni: dotaSound('Hero_Juggernaut.OmniSlash', 'Shiv.Flash.Leap', 'ult'),
  omniHit: dotaSound('Hero_Juggernaut.OmniSlash.Damage', 'Shiv.Flash.Slash'),
}

const juggernaut: Kit = {
  spells: [
    {
      spell: 'blade_fury',
      anim: 'attack_spin_anim',
      loop: true,
      seconds: 2.1,
      close: true,
      lands: 0.3,
      run(a) {
        a.fx(jugg.spin, a.me.pos, { parent: a.me.entity, points: { 5: x(260) }, seconds: 2.1 })
        a.sound(a.me.entity, jugg.furyStart)
        for (const t of [0.3, 0.8, 1.3, 1.8]) {
          a.later(t, () => {
            for (const e of a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, a.me.pos) < 300)) {
              a.fx(jugg.cut, e.chest(), { points: { 2: a.me.chest(), 3: e.chest() }, seconds: 1 })
              a.sound(e.entity, jugg.furyHit)
              a.battle.hit(e, a.me.pos)
            }
          })
        }
        a.later(2.1, () => a.sound(a.me.entity, jugg.furyStop))
      },
    },
    {
      spell: 'blade_dance',
      anim: attackAnim('juggernaut', 1),
      close: true,
      seconds: 0.9,
      lands: 0.3,
      run(a) {
        a.later(0.3, () => {
          a.fx(jugg.crit, a.foe.chest(), { seconds: 1.5 })
          a.sound(a.foe.entity, jugg.critSound)
          a.battle.hit(a.foe, a.me.pos)
        })
      },
    },
  ],
  finisher: {
    spell: 'omnislash',
    anim: 'attack_omni_cast',
    seconds: 2.6,
    lands: 2.1,
    run(a) {
      a.sound(a.me.entity, jugg.omni)
      let angle = Math.random() * 360
      for (let i = 0; i < 6; i++) {
        a.later(0.15 + i * 0.35, () => {
          if (!a.foe.alive) return
          angle += 140
          const from = a.me.pos
          const spot = add(a.foe.pos, scale(rotateFlat({ x: 1, y: 0, z: 0 }, angle), 110))
          a.battle.teleport(a.me, spot, a.foe.pos)
          a.fx(jugg.trail, up(from, 50), { points: { 0: up(from, 50), 1: up(spot, 50) }, seconds: 0.6 })
          a.fx(jugg.slash, a.foe.chest(), { points: { 2: up(spot, 50), 3: a.foe.chest() }, seconds: 1 })
          a.sound(a.foe.entity, jugg.omniHit)
          a.me.puppet?.play(attackAnim('juggernaut', i % 2), 0.35, a.battle.time)
          a.battle.hit(a.foe, spot)
        })
      }
      a.later(2.3, () => a.fx(jugg.end, a.me.pos, { seconds: 2 }))
    },
  },
}

// ---------------------------------------------------------------- Crystal Maiden
const cm = {
  nova: dotaFx('particles/units/heroes/hero_crystalmaiden/maiden_crystal_nova.vpcf', 'particles/abilities/kelvin/kelvin_ice_grenade_explode_v2.vpcf'),
  chill: dotaFx('particles/generic_gameplay/generic_slowed_cold.vpcf', 'particles/abilities/kelvin/kelvin_ice_grenade_slow.vpcf'),
  beam: dotaFx('particles/units/heroes/hero_crystalmaiden/maiden_frostbite.vpcf', 'particles/abilities/kelvin/ice_beam_dmg.vpcf'),
  encased: dotaFx('particles/units/heroes/hero_crystalmaiden/maiden_frostbite_buff.vpcf', 'particles/abilities/kelvin/kelvin_ice_grenade_slow.vpcf'),
  caster: dotaFx('particles/units/heroes/hero_crystalmaiden/maiden_freezing_field_caster.vpcf', 'particles/abilities/kelvin/kelvin_ice_grenade_slow.vpcf'),
  explode: dotaFx('particles/units/heroes/hero_crystalmaiden/maiden_freezing_field_explosion.vpcf', 'particles/abilities/kelvin/kelvin_ice_grenade_explode_v2.vpcf'),
  snow: dotaFx('particles/units/heroes/hero_crystalmaiden/maiden_freezing_field_snow.vpcf', 'particles/abilities/architect/architect_emp_aura_aoe.vpcf'),
  novaSound: dotaSound('Hero_Crystal.CrystalNova', 'Kelvin.IceGrenade.Explode'),
  frostbite: dotaSound('hero_Crystal.frostbite', 'Kelvin.IceDome.Cast'),
  wind: dotaSound('hero_Crystal.freezingField.wind', 'Kelvin.IceBeam.Start', 'ult'),
  boom: dotaSound('hero_Crystal.freezingField.explosion', ''),
}

const crystalMaiden: Kit = {
  spells: [
    {
      spell: 'crystal_nova',
      anim: 'nova_anim',
      lands: 0.35,
      run(a) {
        a.later(0.35, () => {
          const at = a.foe.pos
          a.fx(cm.nova, at, { points: { 1: { x: 425, y: 2, z: 425 } }, seconds: 2.5 })
          a.sound(a.me.entity, cm.novaSound)
          for (const e of a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, at) < 425)) {
            a.fx(cm.chill, e.pos, { parent: e.entity, seconds: 3 })
            a.battle.hit(e, at)
          }
        })
      },
    },
    {
      spell: 'frostbite',
      anim: 'frostbite_anim',
      lands: 0.3,
      run(a) {
        a.later(0.3, () => {
          a.fx(cm.beam, a.me.hand(), { follow: a.foe.entity !== undefined ? { 1: a.foe.entity } : {}, seconds: 1 })
          a.fx(cm.encased, a.foe.pos, { parent: a.foe.entity, seconds: 2.2 })
          const quiet = loopSound(a.foe.entity, cm.frostbite)
          a.later(2.2, quiet)
          a.battle.hit(a.foe, a.me.pos, { stun: 2.2 })
        })
      },
    },
  ],
  finisher: {
    spell: 'freezing_field',
    anim: 'freezing_field_anim_10s',
    loop: true,
    seconds: 3.2,
    lands: 2.6,
    run(a) {
      a.fx(cm.caster, a.me.pos, { parent: a.me.entity, seconds: 3.2 })
      a.fx(cm.snow, a.me.pos, { parent: a.me.entity, points: { 1: radius(810) }, seconds: 3.2 })
      const quiet = loopSound(a.me.entity, cm.wind)
      a.later(3.2, quiet)
      for (let i = 0; i < 15; i++) {
        a.later(0.2 + i * 0.2, () => {
          // Half the blasts fall on the foe, the rest around her.
          const at = i % 2 === 0 ? near(a.foe, 140) : near(a.me, 520)
          a.fx(cm.explode, at, { points: { 1: at }, seconds: 1.5 })
          if (i % 2 === 0) a.soundAt(at, cm.boom)
          if (i % 4 === 0) a.battle.hit(a.foe, at)
        })
      }
    },
  },
}

// ---------------------------------------------------------------- Earth Spirit
const es = {
  smashCaster: dotaFx('particles/units/heroes/hero_earth_spirit/espirit_bouldersmash_caster.vpcf', 'particles/abilities/heavy_barrage_explode.vpcf'),
  smashTrail: dotaFx('particles/units/heroes/hero_earth_spirit/espirit_bouldersmash_target.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf'),
  smashCast: dotaSound('Hero_EarthSpirit.BoulderSmash.Cast', 'Abrams.Melee.Swing.Charged'),
  smashHit: dotaSound('Hero_EarthSpirit.BoulderSmash.Damage', 'Abrams.Charge.HitEnemy'),
  form: dotaFx('particles/units/heroes/hero_earth_spirit/espirit_rollingboulder_form.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf'),
  roll: dotaFx('particles/units/heroes/hero_earth_spirit/espirit_rollingboulder.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf'),
  rollEnd: dotaFx('particles/units/heroes/hero_earth_spirit/espirit_rollingboulder_destroy.vpcf', 'particles/abilities/heavy_barrage_explode.vpcf'),
  rollCast: dotaSound('Hero_EarthSpirit.RollingBoulder.Cast', 'Abrams.Charge.Cast'),
  rollLoop: dotaSound('Hero_EarthSpirit.RollingBoulder.Loop', ''),
  rollHit: dotaSound('Hero_EarthSpirit.RollingBoulder.Target', 'Abrams.Charge.HitEnemy'),
  pulse: dotaFx('particles/units/heroes/hero_earth_spirit/espirit_magnetize_pulse.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  mark: dotaFx('particles/units/heroes/hero_earth_spirit/espirit_magnetize_target.vpcf', 'particles/generic/generic_slow_debuff.vpcf'),
  blast: dotaFx('particles/units/heroes/hero_earth_spirit/espirit_stoneismagnetized_xpld.vpcf', 'particles/abilities/heavy_barrage_explode.vpcf'),
  magnetize: dotaSound('Hero_EarthSpirit.Magnetize.Cast', 'Gigawatt.PowerSurge.Cast', 'ult'),
  tick: dotaSound('Hero_EarthSpirit.Magnetize.Target.Tick', 'Gigawatt.StaticCharge.Proc'),
}

const earthSpirit: Kit = {
  spells: [
    {
      spell: 'boulder_smash',
      anim: 'ability_01_staff_smash_anim',
      close: true,
      lands: 0.3,
      run(a) {
        a.later(0.3, () => {
          a.fx(es.smashCaster, a.me.pos, { points: { 1: a.me.pos, 4: a.me.pos }, seconds: 2 })
          a.sound(a.me.entity, es.smashCast)
          a.fx(es.smashTrail, a.foe.pos, { parent: a.foe.entity, points: { 2: x(0.7) }, seconds: 1.2 })
          a.sound(a.foe.entity, es.smashHit)
          // Smashed away down the bridge.
          const land = add(a.foe.pos, scale(toward(a.me, a.foe), 280))
          a.battle.hit(a.foe, a.me.pos, { lift: { height: 40, seconds: 0.7, land }, stun: 1.0 })
        })
      },
    },
    {
      spell: 'rolling_boulder',
      anim: 'ability_02_roll_start',
      seconds: 1.6,
      lands: 0.9,
      run(a) {
        a.fx(es.form, a.me.pos, { parent: a.me.entity, seconds: 1.0 })
        a.later(0.6, () => {
          const rolling = a.fx(es.roll, a.me.pos, { parent: a.me.entity })
          a.sound(a.me.entity, es.rollCast)
          const quiet = loopSound(a.me.entity, es.rollLoop)
          a.me.puppet?.loop('ability_02_roll_loop_anim', 1, a.battle.time)
          // Through the foe and out the other side.
          const past = add(a.foe.pos, scale(toward(a.me, a.foe), 140))
          const hitAt = Math.max(0.1, (distance(a.me.pos, a.foe.pos) - 60) / 1300)
          a.later(hitAt, () => {
            a.sound(a.foe.entity, es.rollHit)
            a.battle.hit(a.foe, a.me.pos, { stun: 0.9, lift: { height: 70, seconds: 0.5 } })
          })
          a.battle.walk(a.me, past, 1300, () => {
            rolling?.remove()
            quiet()
            a.fx(es.rollEnd, a.me.pos, { points: { 3: a.me.pos, 4: a.me.pos }, seconds: 2 })
            a.me.puppet?.rest()
            a.me.face(a.foe.pos)
          })
        })
      },
    },
  ],
  finisher: {
    spell: 'magnetize',
    anim: 'ability_05_magnetize_ult_vibrate_anim',
    seconds: 1.2,
    lands: 2.3,
    run(a) {
      a.fx(es.pulse, a.me.pos, { points: { 2: x(1) }, seconds: 2 })
      a.sound(a.me.entity, es.magnetize)
      for (const e of a.battle.enemiesOf(a.me)) a.fx(es.mark, e.pos, { parent: e.entity, points: { 2: x(1) }, seconds: 2.5 })
      for (const t of [0.5, 1.0, 1.5, 2.0]) {
        a.later(t, () => {
          a.sound(a.foe.entity, es.tick)
          a.battle.hit(a.foe)
        })
      }
      a.later(2.3, () => a.fx(es.blast, a.foe.pos, { points: { 2: x(1) }, seconds: 2 }))
    },
  },
}

// ---------------------------------------------------------------- Nature's Prophet
const np = {
  sprout: dotaFx('particles/units/heroes/hero_furion/furion_sprout.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
  sproutSound: dotaSound('Hero_Furion.Sprout', 'Bookworm.AOEMagic.Root.Proc'),
  tree: declare('models/props_tree/tree_oak_01.vmdl'),
  start: dotaFx('particles/units/heroes/hero_furion/furion_teleport.vpcf', 'particles/abilities/haze/haze_invis_smoke_bomb.vpcf'),
  end: dotaFx('particles/units/heroes/hero_furion/furion_teleport_end.vpcf', 'particles/abilities/pocket/pocket_satchel_ring_telegraph.vpcf'),
  grow: dotaSound('Hero_Furion.Teleport_Grow', 'Drifter.Stalkers.Mark.Teleport.StartCast'),
  appear: dotaSound('Hero_Furion.Teleport_Appear', 'Drifter.Stalkers.Mark.Teleport'),
  wrathCast: dotaFx('particles/units/heroes/hero_furion/furion_wrath_of_nature_cast.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf'),
  wrath: dotaFx('particles/units/heroes/hero_furion/furion_wrath_of_nature.vpcf', 'particles/abilities/gigawatt/gigawatt_storm_cloud_ground_bolt_endcap.vpcf'),
  wrathHit: dotaFx('particles/units/heroes/hero_furion/furion_wrath_of_nature_impact.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
  wrathSound: dotaSound('Hero_Furion.WrathOfNature_Cast', 'Gigawatt.PowerSurge.ChainMod.Proc', 'ult'),
  wrathDamage: dotaSound('Hero_Furion.WrathOfNature_Damage', 'Gigawatt.PowerSurge.ChainMod.Victim.Impact'),
}

const furion: Kit = {
  spells: [
    {
      spell: 'sprout',
      anim: 'cast_sprout',
      lands: 0.35,
      run(a) {
        a.later(0.35, () => {
          const center = a.foe.pos
          for (let i = 0; i < 8; i++) {
            const at = add(center, scale(rotateFlat({ x: 1, y: 0, z: 0 }, i * 45), 150))
            a.fx(np.sprout, at, { seconds: 2 })
          }
          a.soundAt(center, np.sproutSound)
          a.battle.hit(a.foe, a.me.pos, { stun: 1.2 })
        })
      },
    },
    {
      spell: 'teleportation',
      anim: 'cast_teleportation',
      loop: true,
      seconds: 1.5,
      lands: 1.3,
      run(a) {
        // Out of the fight and back in at the foe's side.
        const side = rotateFlat(toward(a.foe, a.me), Math.random() < 0.5 ? 75 : -75)
        const dest = add(a.foe.pos, scale(side, 300))
        a.fx(np.start, a.me.pos, { parent: a.me.entity, seconds: 1.4 })
        a.fx(np.end, dest, { points: { 1: dest }, seconds: 1.5 })
        const quiet = loopSound(a.me.entity, np.grow)
        a.later(1.3, () => {
          quiet()
          a.battle.teleport(a.me, dest, a.foe.pos)
          a.fx(np.end, dest, { points: { 1: dest }, seconds: 2 })
          a.sound(a.me.entity, np.appear)
          a.me.puppet?.play('teleport_end', 0.6, a.battle.time)
        })
      },
    },
  ],
  finisher: {
    spell: 'wrath_of_nature',
    anim: 'cast_wrath_of_nature',
    seconds: 1.2,
    lands: 0.6,
    run(a) {
      a.fx(np.wrathCast, a.me.pos, { parent: a.me.entity, ...(a.me.entity !== undefined ? { follow: { 1: a.me.entity } } : {}), seconds: 1.5 })
      a.sound(a.me.entity, np.wrathSound)
      // The bolt comes down on the foe, then leaps to the other enemy.
      const targets = [a.foe, ...a.battle.enemiesOf(a.me).filter((e) => e !== a.foe)]
      let from = up(a.foe.pos, 600)
      targets.forEach((t, i) => {
        a.later(0.6 + i * 0.4, () => {
          const to = t.chest()
          a.fx(np.wrath, from, { points: { 1: to }, seconds: 1.2 })
          a.fx(np.wrathHit, to, { follow: t.entity !== undefined ? { 1: t.entity } : {}, seconds: 1.5 })
          a.sound(t.entity, np.wrathDamage)
          a.battle.hit(t, from)
          from = to
        })
      })
    },
  },
}

// ---------------------------------------------------------------- Puck
const puckFx = {
  orb: dotaFx('particles/units/heroes/hero_puck/puck_illusory_orb.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  orbSound: dotaSound('Hero_Puck.Illusory_Orb', 'Gigawatt.StormCloud.Bolt.Cast'),
  orbHit: dotaSound('Hero_Puck.IIllusory_Orb_Damage', ''),
  orbEnd: dotaSound('Hero_Puck.Illusory_Orb.End', ''),
  blink: dotaFx('particles/units/heroes/hero_puck/puck_illusory_orb_blink_out.vpcf', 'particles/abilities/haze/haze_invis_smoke_bomb.vpcf'),
  rift: dotaFx('particles/units/heroes/hero_puck/puck_waning_rift.vpcf', 'particles/abilities/haze/haze_invis_smoke_bomb.vpcf'),
  riftSound: dotaSound('Hero_Puck.Waning_Rift', 'Haze.Smoke.Bomb.Cast'),
  coil: dotaFx('particles/units/heroes/hero_puck/puck_dreamcoil.vpcf', 'particles/abilities/architect/architect_emp_aura_aoe.vpcf'),
  tether: dotaFx('particles/units/heroes/hero_puck/puck_dreamcoil_tether.vpcf', 'particles/abilities/kelvin/ice_beam_dmg.vpcf'),
  snap: dotaFx('particles/units/heroes/hero_puck/puck_dreamcoil_tether_break.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  coilSound: dotaSound('Hero_Puck.Dream_Coil', 'Ghost.Malice.Cast', 'ult'),
  snapSound: dotaSound('Hero_Puck.Dream_Coil_Snap', 'Ghost.Malice.Impact'),
}

const puck: Kit = {
  spells: [
    {
      spell: 'illusory_orb',
      anim: 'cast1_orb_anim',
      lands: 0.6,
      run(a) {
        const dir = toward(a.me, a.foe)
        const start = up(add(a.me.pos, scale(dir, 60)), 60)
        const end = up(add(a.foe.pos, scale(dir, 350)), 60)
        let shown: ReturnType<Act['fx']>
        let quiet = () => {}
        const carrier = a.battle.carrier(start, () => end, 750, (at) => {
          shown?.remove()
          quiet()
          a.soundAt(at, puckFx.orbEnd)
        })
        const e = carrier?.entity()
        shown = a.fx(puckFx.orb, start, e !== undefined ? { follow: { 4: e } } : {})
        quiet = loopSound(carrier, puckFx.orbSound)
        a.later(Math.max(0.1, (distance(start, a.foe.chest()) - 40) / 750), () => {
          a.sound(a.foe.entity, puckFx.orbHit)
          a.battle.hit(a.foe, a.me.pos)
        })
      },
    },
    {
      spell: 'waning_rift',
      anim: 'cast2_rift_anim',
      lands: 0.25,
      run(a) {
        // Puck blinks into the foe's face, and the rift bursts around her.
        const to = add(a.foe.pos, scale(toward(a.foe, a.me), 160))
        a.fx(puckFx.blink, a.me.pos, { seconds: 2 })
        a.battle.teleport(a.me, to, a.foe.pos)
        a.later(0.25, () => {
          a.fx(puckFx.rift, to, { points: { 1: radius(400) }, seconds: 2 })
          a.sound(a.me.entity, puckFx.riftSound)
          for (const e of a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, to) < 400)) a.battle.hit(e, to)
        })
      },
    },
  ],
  finisher: {
    spell: 'dream_coil',
    anim: 'cast5_coil_anim',
    lands: 1.5,
    run(a) {
      const center = add(a.foe.pos, scale(toward(a.foe, a.me), 60))
      const top = up(center, 60)
      a.fx(puckFx.coil, center, { seconds: 2.5 })
      a.sound(a.me.entity, puckFx.coilSound)
      const tether = a.fx(puckFx.tether, top, a.foe.entity !== undefined ? { follow: { 1: a.foe.entity, 2: a.foe.entity } } : {})
      // The foe tries to run, and the coil snaps.
      a.later(0.5, () => a.foe.alive && a.battle.walk(a.foe, add(a.foe.pos, scale(toward(a.me, a.foe), 200)), 220))
      a.later(1.5, () => {
        tether?.remove()
        a.fx(puckFx.snap, a.foe.chest(), { points: { 2: top }, seconds: 1.5 })
        a.sound(a.foe.entity, puckFx.snapSound)
        a.battle.hit(a.foe, center, { stun: 1.5 })
      })
    },
  },
}

// ---------------------------------------------------------------- Brewmaster
const brew = {
  clap: dotaFx('particles/units/heroes/hero_brewmaster/brewmaster_thunder_clap.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  clapDebuff: dotaFx('particles/units/heroes/hero_brewmaster/brewmaster_thunder_clap_debuff.vpcf', 'particles/generic/generic_slow_debuff.vpcf'),
  clapSound: dotaSound('Hero_Brewmaster.ThunderClap', 'Chessmaster.Queen.Slam'),
  throw: dotaFx('particles/units/heroes/hero_brewmaster/brewmaster_cinder_brew_cast.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  pool: dotaFx('particles/units/heroes/hero_brewmaster/brewmaster_cinder_brew_aoe.vpcf', 'particles/abilities/inferno/inferno_incendiary_ground_fire.vpcf'),
  soaked: dotaFx('particles/units/heroes/hero_brewmaster/brewmaster_cinder_brew_debuff.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  throwSound: dotaSound('Hero_Brewmaster.Barrel.Cast', 'Punkgoat.Blasted.Bottle.Smash'),
  landSound: dotaSound('Hero_Brewmaster.CinderBrew.Target', 'Punkgoat.Blasted.Bottle.Smash'),
  stance: dotaFx('particles/units/heroes/hero_brewmaster/brewmaster_drunken_stance_fire.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  crit: dotaFx('particles/units/heroes/hero_brewmaster/brewmaster_drunkenbrawler_crit.vpcf', 'particles/abilities/melee/melee_impact_heavy.vpcf'),
  stanceSound: dotaSound('Hero_Brewmaster.Brawler.Cast', 'Inferno.FlameDash.Modifier.Start'),
  critSound: dotaSound('Hero_Brewmaster.Brawler.Crit', ''),
}

const brewmaster: Kit = {
  spells: [
    {
      spell: 'thunder_clap',
      anim: 'Thunderclap_anim',
      close: true,
      lands: 0.35,
      run(a) {
        a.later(0.35, () => {
          a.fx(brew.clap, a.me.pos, { points: { 1: radius(400) }, seconds: 2 })
          a.sound(a.me.entity, brew.clapSound)
          for (const e of a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, a.me.pos) < 400)) {
            a.fx(brew.clapDebuff, e.pos, { parent: e.entity, seconds: 3 })
            a.battle.hit(e, a.me.pos)
          }
        })
      },
    },
    {
      spell: 'cinder_brew',
      anim: 'Drunken_Haze_anim',
      lands: 0.55,
      run(a) {
        a.later(0.15, () => {
          const to = a.foe.pos
          a.fx(brew.throw, a.me.hand(), { points: { 1: to }, seconds: 0.8 })
          a.sound(a.me.entity, brew.throwSound)
          a.later(0.4, () => {
            a.fx(brew.pool, to, { points: { 1: radius(400) }, seconds: 3 })
            a.soundAt(to, brew.landSound)
            a.fx(brew.soaked, a.foe.pos, { parent: a.foe.entity, points: { 1: a.foe.pos }, seconds: 3 })
            a.battle.hit(a.foe, to)
          })
        })
      },
    },
  ],
  finisher: {
    spell: 'drunken_brawler',
    anim: 'cast_drunken_brawler_gesture',
    close: true,
    seconds: 1.3,
    lands: 0.95,
    run(a) {
      a.fx(brew.stance, a.me.pos, { parent: a.me.entity, seconds: 3 })
      a.sound(a.me.entity, brew.stanceSound)
      a.later(0.6, () => a.me.puppet?.play(attackAnim('brewmaster', 0), 0.7, a.battle.time))
      a.later(0.95, () => {
        a.fx(brew.crit, a.foe.chest(), { points: { 2: a.foe.chest() }, seconds: 1.5 })
        a.sound(a.foe.entity, brew.critSound)
        a.battle.hit(a.foe, a.me.pos, { lift: { height: 30, seconds: 0.4, land: add(a.foe.pos, scale(toward(a.me, a.foe), 120)) } })
      })
    },
  },
}

// ---------------------------------------------------------------- Pudge
const pudgeFx = {
  hook: dotaFx('particles/units/heroes/hero_pudge/pudge_meathook.vpcf', 'particles/abilities/kelvin/ice_beam_dmg.vpcf'),
  hookHit: dotaFx('particles/units/heroes/hero_pudge/pudge_meathook_impact.vpcf', 'particles/abilities/melee/melee_impact_heavy.vpcf'),
  extend: dotaSound('Hero_Pudge.AttackHookExtend', 'Bebop.Hook.Cast'),
  impact: dotaSound('Hero_Pudge.AttackHookImpact', 'Bebop.Hook.NPC'),
  retract: dotaSound('Hero_Pudge.AttackHookRetract', 'Bebop.Hook.Retract'),
  home: dotaSound('Hero_Pudge.AttackHookRetractStop', ''),
  rot: dotaFx('particles/units/heroes/hero_pudge/pudge_rot.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  rotted: dotaOnly('particles/units/heroes/hero_pudge/pudge_rot_recipient.vpcf'),
  rotSound: dotaSound('Hero_Pudge.Rot', 'Damage.Receive.Poison'),
  gore: dotaFx('particles/units/heroes/hero_pudge/pudge_dismember.vpcf', 'particles/abilities/melee/melee_impact_heavy.vpcf'),
  bite: dotaSound('Hero_Pudge.Dismember', 'Viper.HookBlade.Impact', 'ult'),
  swings: dotaSound('Hero_Pudge.DismemberSwings', ''),
}
const hookSpeed = 1600
const on = x(1)
const off = x(0)

const pudge: Kit = {
  spells: [
    {
      spell: 'meat_hook',
      anim: 'pudge_meathook_start_anim',
      seconds: 1.6,
      lands: 0.6,
      run(a) {
        a.later(0.3, () => {
          // The head flies out to the foe, then rides it back as Pudge drags it home.
          const from = a.me.hand()
          const home = add(a.me.pos, scale(toward(a.me, a.foe), 110))
          const head = a.battle.point(from)
          const e = head?.entity()
          const chain = a.fx(pudgeFx.hook, from, {
            parent: a.me.entity,
            points: { 2: { x: hookSpeed * 1.3, y: 1300, z: 100 }, 3: x(((1300 / hookSpeed) * 2 + 2) / 0.9), 4: on, 5: off },
            ...(e !== undefined ? { follow: { 1: e } } : {}),
          })
          let quiet = loopSound(a.me.entity, pudgeFx.extend)
          let at = from
          let caught = false
          a.battle.move((_now, dt) => {
            if (!caught) {
              const goal = a.foe.chest()
              const left = distance(at, goal)
              const step = hookSpeed * dt
              if (left > step) at = add(at, scale(sub(goal, at), step / left))
              else {
                at = goal
                caught = true
                a.fx(pudgeFx.hookHit, goal, { seconds: 1.5 })
                a.sound(a.foe.entity, pudgeFx.impact)
                chain?.set(4, off)
                chain?.set(5, on)
                quiet()
                quiet = loopSound(a.me.entity, pudgeFx.retract)
                a.battle.stun(a.foe, distance(a.foe.pos, home) / 1100 + 0.5)
                a.battle.walk(a.foe, home, 1100)
                a.foe.face(a.me.pos)
              }
            } else {
              at = a.foe.chest()
              if (a.foe.walk === undefined) {
                chain?.remove()
                quiet()
                a.sound(a.me.entity, pudgeFx.home)
                head?.remove()
                return false
              }
            }
            head?.move(at)
            return true
          })
        })
      },
    },
    {
      spell: 'rot',
      anim: 'pudge_rot',
      close: true,
      seconds: 1.4,
      lands: 0.2,
      run(a) {
        a.fx(pudgeFx.rot, a.me.pos, { parent: a.me.entity, points: { 1: radius(250) }, seconds: 2.6 })
        const quiet = loopSound(a.me.entity, pudgeFx.rotSound)
        a.later(2.6, quiet)
        a.fx(pudgeFx.rotted, a.foe.pos, { parent: a.foe.entity, seconds: 2.6 })
        for (const t of [0.2, 0.9, 1.6, 2.3]) a.later(t, () => distance(a.foe.pos, a.me.pos) < 300 && a.battle.hit(a.foe, a.me.pos))
      },
    },
  ],
  finisher: {
    spell: 'dismember',
    anim: 'pudge_dismember_start',
    close: true,
    seconds: 2.5,
    lands: 2.2,
    run(a) {
      a.later(0.3, () => a.me.puppet?.loop('pudge_dismember_mid_anim', 2.2, a.battle.time))
      a.fx(pudgeFx.gore, a.foe.pos, { parent: a.foe.entity, seconds: 2.4 })
      a.sound(a.me.entity, pudgeFx.swings)
      a.battle.stun(a.foe, 2.3)
      for (const t of [0.3, 0.75, 1.2, 1.65, 2.1]) {
        a.later(t, () => {
          a.sound(a.foe.entity, pudgeFx.bite)
          a.battle.hit(a.foe, a.me.pos)
        })
      }
    },
  },
}

// ---------------------------------------------------------------- Tiny
const tinyFx = {
  rocks: dotaFx('particles/units/heroes/hero_tiny/tiny_avalanche_projectile.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf'),
  avalanche: dotaFx('particles/units/heroes/hero_tiny/tiny_avalanche.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  avalancheSound: dotaSound('Ability.Avalanche', 'Lash.A4.Death.Slam.Throw'),
  blur: dotaFx('particles/units/heroes/hero_tiny/tiny_toss_blur.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf'),
  tossImpact: dotaFx('particles/units/heroes/hero_tiny/tiny_toss_impact.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  tossThrow: dotaSound('Ability.TossThrow', 'Lash.A4.Death.Slam.Throw'),
  tossTarget: dotaSound('Hero_Tiny.Toss.Target', ''),
  tossLand: dotaSound('Ability.TossImpact', 'Abrams.A4.Leap.Impact'),
  tree: dotaFx('particles/units/heroes/hero_tiny/tiny_tree_proj.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf'),
  cleave: dotaFx('particles/units/heroes/hero_tiny/tiny_craggy_cleave.vpcf', 'particles/abilities/melee/melee_impact_heavy.vpcf'),
  treeThrow: dotaSound('Hero_Tiny.Tree.Throw', 'Lash.A4.Death.Slam.Throw'),
  treeHit: dotaSound('Hero_Tiny_Tree.Impact', 'Wood.Prop.Impact'),
}

const tiny: Kit = {
  spells: [
    {
      spell: 'avalanche',
      anim: 'tiny_04_avalanche_alt',
      lands: 0.7,
      run(a) {
        a.later(0.3, () => {
          // The rocks fly by their own velocity (CP1) and are moved along with it.
          const from = a.me.hand()
          const target = a.foe.pos
          const flight = Math.max(0.15, distance(from, target) / 1500)
          const rocks = a.fx(tinyFx.rocks, from, { points: { 1: scale(flat(sub(target, from)), 1500) } })
          a.soundAt(target, tinyFx.avalancheSound)
          let t = 0
          a.battle.move((_now, dt) => {
            t += dt
            const k = Math.min(1, t / flight)
            rocks?.move(add(from, scale(sub(target, from), k)))
            if (k < 1) return true
            rocks?.remove()
            a.fx(tinyFx.avalanche, target, { points: { 1: x(370) }, seconds: 2.5 })
            for (const w of [0, 0.5, 1.0]) a.later(w, () => distance(a.foe.pos, target) < 370 && a.battle.hit(a.foe, target, w === 0 ? { stun: 1.2 } : {}))
            return false
          })
        })
      },
    },
    {
      spell: 'toss',
      anim: 'tiny_04_cast_toss',
      close: true,
      seconds: 1.2,
      lands: 1.4,
      run(a) {
        a.later(0.3, () => {
          // Up over Tiny's head and down hard behind the foe's own line.
          const land = add(a.foe.pos, scale(toward(a.me, a.foe), 260))
          a.fx(tinyFx.blur, a.foe.pos, { parent: a.foe.entity, seconds: 1.1 })
          a.sound(a.me.entity, tinyFx.tossThrow)
          a.sound(a.foe.entity, tinyFx.tossTarget)
          a.battle.hit(a.foe, a.me.pos, { lift: { height: 280, seconds: 1.1, land } })
          a.later(1.1, () => {
            a.fx(tinyFx.tossImpact, land, { seconds: 2 })
            a.soundAt(land, tinyFx.tossLand)
            a.battle.hit(a.foe, land, { stun: 0.9 })
          })
        })
      },
    },
  ],
  finisher: {
    spell: 'tree_grab',
    anim: 'tiny_04_tree_throw',
    seconds: 1.3,
    lands: 0.9,
    run(a) {
      a.later(0.35, () => {
        const from = a.me.hand()
        const speed = 1000
        let tree: ReturnType<Act['fx']>
        const head = a.battle.carrier(from, () => a.foe.chest(), speed, (at) => {
          tree?.remove()
          a.sound(a.foe.entity, tinyFx.treeHit)
          a.fx(tinyFx.cleave, at, { points: { 1: at, 2: add(at, scale(toward(a.me, a.foe), 120)) }, seconds: 1.5 })
          a.battle.hit(a.foe, a.me.pos, { stun: 0.6 })
        })
        const e = head?.entity()
        tree = a.fx(tinyFx.tree, from, { points: { 2: x(speed * 1.2) }, ...(e !== undefined ? { follow: { 1: e } } : {}) })
        a.sound(a.me.entity, tinyFx.treeThrow)
      })
    },
  },
}

// ---------------------------------------------------------------- Sniper
const sniperFx = {
  launch: dotaFx('particles/units/heroes/hero_sniper/sniper_shrapnel_launch.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  rain: dotaFx('particles/units/heroes/hero_sniper/sniper_shrapnel.vpcf', 'particles/abilities/inferno/inferno_incendiary_ground_fire.vpcf'),
  shoot: dotaSound('Hero_Sniper.ShrapnelShoot', 'Priest.Grenade.Cast'),
  shatter: dotaSound('Hero_Sniper.ShrapnelShatter', 'Priest.Grenade.Explode'),
  slowed: dotaFx('particles/units/heroes/hero_sniper/sniper_headshot_slow.vpcf', 'particles/generic/generic_slow_debuff.vpcf'),
  crosshair: dotaFx('particles/units/heroes/hero_sniper/sniper_crosshair.vpcf', 'particles/abilities/pocket/pocket_satchel_ring_telegraph.vpcf'),
  bullet: dotaFx('particles/units/heroes/hero_sniper/sniper_assassinate.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  impact: dotaFx('particles/units/heroes/hero_sniper/sniper_assassinate_impact_sparks.vpcf', 'particles/abilities/heavy_barrage_explode.vpcf'),
  load: dotaSound('Ability.AssassinateLoad', 'Hornet.Assassinate.Cast', 'ult'),
  fire: dotaSound('Ability.Assassinate', 'Hornet.Assassinate.Charge.Complete', 'ult'),
  hit: dotaSound('Hero_Sniper.AssassinateDamage', 'Hornet.Assassinate.Impact'),
}

const sniper: Kit = {
  spells: [
    {
      spell: 'shrapnel',
      anim: 'MGC_sniper_schrapnal_anim',
      lands: 1.2,
      run(a) {
        const at = a.foe.pos
        a.fx(sniperFx.launch, a.me.hand(), { points: { 1: up(at, 600) }, seconds: 1.5 })
        a.sound(a.me.entity, sniperFx.shoot)
        a.later(1.2, () => {
          a.fx(sniperFx.rain, at, { points: { 1: { x: 475, y: 1, z: 1 } }, seconds: 3 })
          a.soundAt(at, sniperFx.shatter)
          for (const t of [0, 0.6, 1.2]) a.later(t, () => distance(a.foe.pos, at) < 475 && a.battle.hit(a.foe, at))
        })
      },
    },
    {
      spell: 'headshot',
      seconds: 0.8,
      lands: 0.5,
      run(a) {
        a.battle.attack(a.me, a.foe)
        a.later(0.5, () => {
          a.fx(sniperFx.slowed, a.foe.pos, { parent: a.foe.entity, seconds: 2 })
          a.sound(a.foe.entity, sniperFx.hit)
          // Knocked back a step.
          a.battle.hit(a.foe, a.me.pos, { lift: { height: 15, seconds: 0.3, land: add(a.foe.pos, scale(toward(a.me, a.foe), 70)) } })
        })
      },
    },
  ],
  finisher: {
    spell: 'assassinate',
    anim: 'MGC_assassinate_anim',
    seconds: 2.0,
    lands: 1.9,
    run(a) {
      a.fx(sniperFx.crosshair, up(a.foe.pos, 120), { parent: a.foe.entity, seconds: 1.7 })
      a.sound(a.me.entity, sniperFx.load)
      a.later(1.6, () => {
        a.me.puppet?.play('sniper_assassinate_cast4_aggressive_anim', 0.6, a.battle.time)
        a.sound(a.me.entity, sniperFx.fire)
        a.battle.bolt(sniperFx.bullet, a.me.hand(), a.foe, 2500, () => {
          const c = a.foe.chest()
          a.fx(sniperFx.impact, c, { points: { 1: c }, seconds: 2 })
          a.sound(a.foe.entity, sniperFx.hit)
          a.battle.hit(a.foe, a.me.pos)
        }, { hand: a.me.entity })
      })
    },
  },
}

// ---------------------------------------------------------------- Ancient Apparition
const aa = {
  curse: dotaFx('particles/units/heroes/hero_ancient_apparition/ancient_apparition_cold_feet.vpcf', 'particles/generic/generic_slow_debuff.vpcf'),
  curseMark: dotaFx('particles/units/heroes/hero_ancient_apparition/ancient_apparition_cold_feet_marker.vpcf', 'particles/abilities/kelvin/kelvin_ice_grenade_slow.vpcf'),
  frozen: dotaFx('particles/units/heroes/hero_ancient_apparition/ancient_apparition_cold_feet_frozen.vpcf', 'particles/abilities/kelvin/kelvin_ice_grenade_slow.vpcf'),
  curseSound: dotaSound('Hero_Ancient_Apparition.ColdFeetCast', 'Ghost.Malice.Cast'),
  freeze: dotaSound('Hero_Ancient_Apparition.ColdFeetFreeze', 'Mods.Tech.Arctic.Blast.Freeze.Proc'),
  vortex: dotaFx('particles/units/heroes/hero_ancient_apparition/ancient_ice_vortex.vpcf', 'particles/abilities/kelvin/kelvin_ice_grenade_slow.vpcf'),
  vortexSound: dotaSound('Hero_Ancient_Apparition.IceVortexCast', 'Kelvin.IceDome.Cast'),
  ball: dotaFx('particles/units/heroes/hero_ancient_apparition/ancient_apparition_ice_blast_final.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  blastMark: dotaFx('particles/units/heroes/hero_ancient_apparition/ancient_apparition_ice_blast_marker.vpcf', 'particles/abilities/kelvin/kelvin_ice_grenade_slow.vpcf'),
  burst: dotaFx('particles/units/heroes/hero_ancient_apparition/ancient_apparition_ice_blast_explode.vpcf', 'particles/abilities/heavy_barrage_explode.vpcf'),
  frost: dotaFx('particles/units/heroes/hero_ancient_apparition/ancient_apparition_ice_blast_debuff.vpcf', 'particles/abilities/kelvin/kelvin_ice_grenade_slow.vpcf'),
  release: dotaSound('Hero_Ancient_Apparition.IceBlastRelease.Cast', 'Kelvin.IceGrenade.Cast', 'ult'),
  blastHit: dotaSound('Hero_Ancient_Apparition.IceBlast.Target', 'Kelvin.IceGrenade.Explode', 'ult'),
}

const ancientApparition: Kit = {
  spells: [
    {
      spell: 'cold_feet',
      anim: 'aa_coldfeet_anim',
      lands: 1.8,
      run(a) {
        const at = a.foe.pos
        a.fx(aa.curse, at, { parent: a.foe.entity, points: { 1: at }, seconds: 1.8 })
        a.fx(aa.curseMark, at, { points: { 1: at }, seconds: 1.8 })
        a.sound(a.foe.entity, aa.curseSound)
        a.later(1.8, () => {
          a.fx(aa.frozen, a.foe.pos, { parent: a.foe.entity, seconds: 1.8 })
          a.sound(a.foe.entity, aa.freeze)
          a.battle.hit(a.foe, undefined, { stun: 1.8 })
        })
      },
    },
    {
      spell: 'ice_vortex',
      anim: 'aa_icevortex_anim',
      lands: 0.3,
      run(a) {
        const at = a.foe.pos
        a.fx(aa.vortex, at, { points: { 5: x(275) }, seconds: 4 })
        a.soundAt(at, aa.vortexSound)
        a.later(0.3, () => a.battle.hit(a.foe, at))
      },
    },
  ],
  finisher: {
    spell: 'ice_blast',
    anim: 'aa_iceblast_anim',
    seconds: 1.2,
    lands: 1.0,
    run(a) {
      a.later(0.3, () => {
        const target = a.foe.pos
        const from = a.me.hand()
        const flight = Math.max(0.2, distance(from, target) / 1000)
        a.fx(aa.blastMark, target, { points: { 1: x(300) }, seconds: flight + 0.4 })
        a.fx(aa.ball, from, { points: { 1: scale(flat(sub(target, from)), 1000), 5: x(flight) }, seconds: flight + 0.3 })
        a.sound(a.me.entity, aa.release)
        a.later(flight, () => {
          a.fx(aa.burst, target, { points: { 3: target }, seconds: 3 })
          a.soundAt(target, aa.blastHit)
          a.fx(aa.frost, a.foe.pos, { parent: a.foe.entity, seconds: 3 })
          a.battle.hit(a.foe, from)
        })
      })
    },
  },
}

// ---------------------------------------------------------------- Necrophos
const necro = {
  pulse: dotaFx('particles/units/heroes/hero_necrolyte/necrolyte_pulse_enemy.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
  heal: dotaFx('particles/units/heroes/hero_necrolyte/necrolyte_pulse_friend.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
  pulseSound: dotaSound('Hero_Necrolyte.DeathPulse', 'Damage.Receive.Poison'),
  spirit: dotaFx('particles/units/heroes/hero_necrolyte/necrolyte_spirit.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  spiritDebuff: dotaOnly('particles/units/heroes/hero_necrolyte/necrolyte_spirit_debuff.vpcf'),
  shroud: dotaSound('Hero_Necrolyte.SpiritForm.Cast', 'Damage.Receive.Poison'),
  reach: dotaFx('particles/units/heroes/hero_necrolyte/necrolyte_scythe_start.vpcf', 'particles/abilities/melee/melee_impact_heavy.vpcf'),
  scythe: dotaFx('particles/units/heroes/hero_necrolyte/necrolyte_scythe.vpcf', 'particles/abilities/melee/melee_impact_heavy.vpcf'),
  scytheCast: dotaSound('Hero_Necrolyte.ReapersScythe.Cast', '', 'ult'),
  scytheHit: dotaSound('Hero_Necrolyte.ReapersScythe.Target', 'Viper.HookBlade.Impact', 'ult'),
}

const necrolyte: Kit = {
  spells: [
    {
      spell: 'death_pulse',
      anim: 'cast_wave_anim',
      lands: 0.6,
      run(a) {
        a.later(0.25, () => {
          a.sound(a.me.entity, necro.pulseSound)
          for (const e of a.battle.enemiesOf(a.me)) a.battle.bolt(necro.pulse, a.me.chest(), e, 1200, () => a.battle.hit(e, a.me.pos))
          for (const f of a.battle.alliesOf(a.me)) a.battle.bolt(necro.heal, a.me.chest(), f, 1200)
        })
      },
    },
    {
      spell: 'ghost_shroud',
      anim: 'cast_ghost_shroud',
      lands: 0.2,
      run(a) {
        a.fx(necro.spirit, a.me.pos, { parent: a.me.entity, seconds: 3.5 })
        a.sound(a.me.entity, necro.shroud)
        a.battle.fade(a.me, 110)
        for (const e of a.battle.enemiesOf(a.me)) a.fx(necro.spiritDebuff, e.pos, { parent: e.entity, seconds: 3.5 })
        a.later(3.5, () => a.me.alive && a.battle.fade(a.me, 255))
      },
    },
  ],
  finisher: {
    spell: 'reapers_scythe',
    anim: 'cast_ult_anim',
    seconds: 1.6,
    lands: 1.5,
    run(a) {
      a.fx(necro.reach, a.me.pos, { ...(a.foe.entity !== undefined ? { follow: { 1: a.foe.entity } } : {}), seconds: 1.5 })
      a.fx(necro.scythe, a.foe.pos, { parent: a.foe.entity, seconds: 2 })
      a.sound(a.me.entity, necro.scytheCast)
      a.sound(a.foe.entity, necro.scytheHit)
      a.battle.stun(a.foe, 1.5)
    },
  },
}

// ---------------------------------------------------------------- Legion Commander
const lc = {
  odds: dotaFx('particles/units/heroes/hero_legion_commander/legion_commander_odds.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  oddsHit: dotaOnly('particles/units/heroes/hero_legion_commander/legion_commander_odds_dmga.vpcf'),
  oddsBuff: dotaOnly('particles/units/heroes/hero_legion_commander/legion_commander_odds_buff.vpcf'),
  oddsCast: dotaSound('Hero_LegionCommander.Overwhelming.Location', 'Abrams.Melee.Swing'),
  oddsHero: dotaSound('Hero_LegionCommander.Overwhelming.Hero', ''),
  oddsBuffSound: dotaSound('Hero_LegionCommander.Overwhelming.Buff', ''),
  press: dotaFx('particles/units/heroes/hero_legion_commander/legion_commander_press.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  pressSound: dotaSound('Hero_LegionCommander.PressTheAttack', ''),
  ring: dotaFx('particles/units/heroes/hero_legion_commander/legion_duel_ring.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  duelBuff: dotaOnly('particles/units/heroes/hero_legion_commander/legion_commander_duel_buff.vpcf'),
  duelWon: dotaOnly('particles/units/heroes/hero_legion_commander/legion_commander_duel_victory.vpcf'),
  duelCast: dotaSound('Hero_LegionCommander.Duel.Cast', '', 'ult'),
  duel: dotaSound('Hero_LegionCommander.Duel', 'Abrams.Melee.Swing', 'ult'),
  duelVictory: dotaSound('Hero_LegionCommander.Duel.Victory', '', 'ult'),
}

const legionCommander: Kit = {
  spells: [
    {
      spell: 'overwhelming_odds',
      anim: 'legion_commander_overodds_anim',
      lands: 0.4,
      run(a) {
        const at = a.foe.pos
        const caught = a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, at) < 600)
        a.fx(lc.odds, at, { points: { 4: radius(600), 1: at, 3: at, 5: x(12 + caught.length * 2), 6: at }, seconds: 2.5 })
        a.sound(a.me.entity, lc.oddsCast)
        a.later(0.4, () => {
          for (const e of caught) {
            a.fx(lc.oddsHit, e.pos, { parent: e.entity, seconds: 1.5 })
            a.sound(e.entity, lc.oddsHero)
            a.battle.hit(e, at)
          }
          a.fx(lc.oddsBuff, a.me.pos, { parent: a.me.entity, points: { 2: radius(1) }, seconds: 3 })
          a.sound(a.me.entity, lc.oddsBuffSound)
        })
      },
    },
    {
      spell: 'press_the_attack',
      anim: 'legion_commander_press_anim',
      lands: 0.2,
      run(a) {
        // On an ally if one still fights, else on herself.
        const who = a.battle.alliesOf(a.me)[0] ?? a.me
        a.fx(lc.press, who.pos, { parent: who.entity, points: { 1: who.pos, 2: who.pos, 3: who.pos }, seconds: 3 })
        a.sound(who.entity, lc.pressSound)
      },
    },
  ],
  finisher: {
    spell: 'duel',
    anim: 'legion_commander_duel_anim',
    close: true,
    seconds: 2.9,
    lands: 2.3,
    run(a) {
      const mid = add(a.me.pos, scale(sub(a.foe.pos, a.me.pos), 0.5))
      a.fx(lc.ring, mid, { seconds: 2.6 })
      for (const f of [a.me, a.foe]) a.fx(lc.duelBuff, f.pos, { parent: f.entity, seconds: 2.6 })
      a.sound(a.me.entity, lc.duelCast)
      a.sound(a.me.entity, lc.duel)
      // Only the duel's own blows while it lasts.
      a.battle.hold(a.foe, 2.4)
      // Blow for blow; she lands the last.
      for (const [t, who] of [[0.5, 'me'], [0.8, 'foe'], [1.2, 'me'], [1.5, 'foe'], [1.9, 'me']] as const) {
        a.later(t, () => {
          const [f, o] = who === 'me' ? [a.me, a.foe] : [a.foe, a.me]
          a.battle.attack(f, o)
        })
      }
      a.later(2.3, () => {
        a.me.puppet?.play('legion_commander_duel_kill_anim', 1.2, a.battle.time)
        a.fx(lc.duelWon, a.me.pos, { parent: a.me.entity, seconds: 3 })
        a.sound(a.me.entity, lc.duelVictory)
      })
    },
  },
}

// ---------------------------------------------------------------- Bristleback
const bb = {
  goo: dotaFx('particles/units/heroes/hero_bristleback/bristleback_viscous_nasal_goo.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  dripping: dotaOnly('particles/units/heroes/hero_bristleback/bristleback_viscous_nasal_goo_debuff.vpcf'),
  stack: dotaOnly('particles/units/heroes/hero_bristleback/bristleback_viscous_nasal_stack.vpcf'),
  gooCast: dotaSound('Hero_Bristleback.ViscousGoo.Cast', ''),
  gooHit: dotaSound('Hero_Bristleback.ViscousGoo.Target', 'Damage.Receive.Poison'),
  spray: dotaFx('particles/units/heroes/hero_bristleback/bristleback_quill_spray.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  quilled: dotaOnly('particles/units/heroes/hero_bristleback/bristleback_quill_spray_impact.vpcf'),
  sprayCast: dotaSound('Hero_Bristleback.QuillSpray.Cast', 'Abrams.Melee.Swing'),
  sprayHit: dotaSound('Hero_Bristleback.QuillSpray.Target', ''),
  fury: dotaOnly('particles/units/heroes/hero_bristleback/bristleback_warpath.vpcf'),
  furySound: dotaSound('Hero_Bristleback.Bristleback.Active', ''),
}

function spray(a: Act): void {
  a.fx(bb.spray, a.me.pos, { seconds: 2 })
  a.sound(a.me.entity, bb.sprayCast)
  for (const e of a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, a.me.pos) < 650)) {
    a.fx(bb.quilled, e.pos, { parent: e.entity, ...(e.entity !== undefined ? { follow: { 1: e.entity } } : {}), seconds: 1.5 })
    a.sound(e.entity, bb.sprayHit)
    a.battle.hit(e, a.me.pos)
  }
}

const bristleback: Kit = {
  spells: [
    {
      spell: 'viscous_nasal_goo',
      anim: 'nasal_goo_anim',
      lands: 0.7,
      run(a) {
        a.later(0.25, () => {
          a.sound(a.me.entity, bb.gooCast)
          a.battle.bolt(bb.goo, a.me.hand(), a.foe, 1200, () => {
            a.fx(bb.dripping, a.foe.pos, { parent: a.foe.entity, seconds: 4 })
            a.fx(bb.stack, up(a.foe.pos, 130), { parent: a.foe.entity, points: { 1: { x: 0, y: 2, z: 0 } }, seconds: 4 })
            a.sound(a.foe.entity, bb.gooHit)
            a.battle.hit(a.foe, a.me.pos)
          })
        })
      },
    },
    {
      spell: 'quill_spray',
      anim: 'quill_spray',
      seconds: 0.8,
      lands: 0.15,
      run(a) {
        a.later(0.15, () => spray(a))
      },
    },
  ],
  finisher: {
    spell: 'warpath',
    anim: 'quill_spray',
    close: true,
    seconds: 1.8,
    lands: 1.45,
    run(a) {
      // Worked into a fury: his fists glow, and the quills fly three times.
      const follow: Record<number, number> = {}
      const r = a.me.handEntity(0)
      const l = a.me.handEntity(1)
      if (r !== undefined) follow[3] = r
      if (l !== undefined) follow[4] = l
      a.fx(bb.fury, a.me.pos, { parent: a.me.entity, follow, seconds: 4 })
      a.sound(a.me.entity, bb.furySound)
      for (const t of [0.15, 0.8, 1.45]) {
        a.later(t, () => {
          a.me.puppet?.play('quill_spray', 0.6, a.battle.time)
          spray(a)
        })
      }
    },
  },
}

// ---------------------------------------------------------------- Lion
const lionFx = {
  spikes: dotaFx('particles/units/heroes/hero_lion/lion_spell_impale.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
  spiked: dotaOnly('particles/units/heroes/hero_lion/lion_spell_impale_hit_spikes.vpcf'),
  impale: dotaSound('Hero_Lion.Impale', 'Abrams.Melee.Swing'),
  impaleHit: dotaSound('Hero_Lion.ImpaleHitTarget', ''),
  impaleLand: dotaSound('Hero_Lion.ImpaleTargetLand', 'Damage.Send.Crit'),
  poof: dotaFx('particles/units/heroes/hero_lion/lion_spell_voodoo.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
  voodoo: dotaSound('Hero_Lion.Voodoo', ''),
  hexed: dotaSound('Hero_Lion.Hex.Target', 'Damage.Receive.Poison'),
  finger: dotaFx('particles/units/heroes/hero_lion/lion_spell_finger_of_death.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
  fingerSound: dotaSound('Hero_Lion.FingerOfDeath', '', 'ult'),
  fingerHit: dotaSound('Hero_Lion.FingerOfDeathImpact', 'Damage.Send.Crit', 'ult'),
}

const lion: Kit = {
  spells: [
    {
      spell: 'earth_spike',
      anim: 'impale_anim',
      lands: 0.6,
      run(a) {
        a.later(0.3, () => {
          const dir = toward(a.me, a.foe)
          const start = add(a.me.pos, scale(dir, 60))
          a.fx(lionFx.spikes, start, { points: { 1: scale(dir, 1600) }, seconds: 1.5 })
          a.sound(a.me.entity, lionFx.impale)
          // Everyone on the line goes up, the nearest first.
          for (const e of a.battle.enemiesOf(a.me)) {
            const along = (e.pos.x - start.x) * dir.x + (e.pos.y - start.y) * dir.y
            const off = Math.abs((e.pos.x - start.x) * dir.y - (e.pos.y - start.y) * dir.x)
            if (along < 0 || along > 950 || off > 140) continue
            a.later(along / 1600, () => {
              a.fx(lionFx.spiked, e.pos, { points: { 1: e.pos, 2: e.pos }, seconds: 2 })
              a.sound(e.entity, lionFx.impaleHit)
              a.battle.hit(e, a.me.pos, { lift: { height: 150, seconds: 0.55 }, stun: 1.6 })
              a.later(0.55, () => a.sound(e.entity, lionFx.impaleLand))
            })
          }
        })
      },
    },
    {
      spell: 'hex',
      anim: 'voodoo_anim',
      lands: 0.3,
      run(a) {
        a.later(0.3, () => {
          a.fx(lionFx.poof, a.foe.pos, { points: { 1: a.foe.pos }, seconds: 2 })
          a.sound(a.me.entity, lionFx.voodoo)
          a.sound(a.foe.entity, lionFx.hexed)
          a.battle.hex(a.foe, 2.6)
          a.later(2.6, () => a.foe.alive && a.fx(lionFx.poof, a.foe.pos, { seconds: 1.5 }))
        })
      },
    },
  ],
  finisher: {
    spell: 'finger_of_death',
    anim: 'finger_anim',
    seconds: 1.0,
    lands: 0.35,
    run(a) {
      a.later(0.1, () => {
        const hand = a.me.handEntity(1)
        const c = a.foe.chest()
        a.fx(lionFx.finger, a.me.hand(1), {
          ...(hand !== undefined ? { parent: hand } : {}),
          ...(a.foe.entity !== undefined ? { follow: { 1: a.foe.entity } } : {}),
          points: { 2: c },
          seconds: 2,
        })
        a.sound(a.me.entity, lionFx.fingerSound)
        a.later(0.25, () => {
          a.sound(a.foe.entity, lionFx.fingerHit)
          a.battle.hit(a.foe, a.me.pos)
        })
      })
    },
  },
}

// ---------------------------------------------------------------- Axe
const axeFx = {
  roar: dotaFx('particles/units/heroes/hero_axe/axe_beserkers_call_owner.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  called: dotaOnly('particles/units/heroes/hero_axe/axe_beserkers_call_hero_effect.vpcf'),
  call: dotaSound('Hero_Axe.Berserkers_Call', 'Abrams.Melee.Swing'),
  spin: dotaFx('particles/units/heroes/hero_axe/axe_counterhelix.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  helix: dotaSound('Hero_Axe.CounterHelix', 'Abrams.Melee.Swing'),
  cull: dotaFx('particles/units/heroes/hero_axe/axe_culling_blade_kill.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
  culled: dotaSound('Hero_Axe.Culling_Blade_Success', 'Damage.Send.Crit', 'ult'),
}

const axe: Kit = {
  spells: [
    {
      spell: 'berserkers_call',
      anim: 'berserkers_call',
      lands: 0.3,
      run(a) {
        a.later(0.2, () => {
          a.fx(axeFx.roar, a.me.pos, { parent: a.me.entity, points: { 1: a.me.pos, 2: radius(330) }, seconds: 1.5 })
          a.sound(a.me.entity, axeFx.call)
          // Everyone near is drawn to him, and comes at him.
          for (const e of a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, a.me.pos) < 450)) {
            a.fx(axeFx.called, e.pos, { parent: e.entity, seconds: 2.4 })
            a.battle.walk(e, add(a.me.pos, scale(toward(a.me, e), 110)), 380)
          }
        })
      },
    },
    {
      spell: 'counter_helix',
      anim: 'counter_helix_anim',
      close: true,
      seconds: 1.4,
      lands: 0.2,
      run(a) {
        // Struck, he spins: twice, the blades catching everyone close.
        for (const t of [0.1, 0.7]) {
          a.later(t, () => {
            a.me.puppet?.play('counter_helix_anim', 0.5, a.battle.time)
            a.fx(axeFx.spin, a.me.pos, { parent: a.me.entity, seconds: 1 })
            a.sound(a.me.entity, axeFx.helix)
            for (const e of a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, a.me.pos) < 300)) a.battle.hit(e, a.me.pos)
          })
        }
      },
    },
  ],
  finisher: {
    spell: 'culling_blade',
    anim: 'culling_blade_anim',
    close: true,
    seconds: 1.2,
    lands: 0.45,
    run(a) {
      a.later(0.45, () => {
        a.fx(axeFx.cull, a.foe.pos, { points: { 4: a.foe.pos }, seconds: 3 })
        a.sound(a.foe.entity, axeFx.culled)
        a.battle.hit(a.foe, a.me.pos)
      })
    },
  },
}

// ---------------------------------------------------------------- Witch Doctor
const wdFx = {
  cask: dotaFx('particles/units/heroes/hero_witchdoctor/witchdoctor_cask.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  caskBurst: dotaOnly('particles/units/heroes/hero_witchdoctor/witchdoctor_cask_explosion.vpcf'),
  caskCast: dotaSound('Hero_WitchDoctor.Paralyzing_Cask_Cast', 'Abrams.Melee.Swing'),
  caskBounce: dotaSound('Hero_WitchDoctor.Paralyzing_Cask_Bounce', 'Damage.Send.Crit'),
  curse: dotaFx('particles/units/heroes/hero_witchdoctor/witchdoctor_maledict_aoe.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
  cursed: dotaOnly('particles/units/heroes/hero_witchdoctor/witchdoctor_maledict_dot.vpcf'),
  curseBurst: dotaOnly('particles/units/heroes/hero_witchdoctor/witchdoctor_maledict.vpcf'),
  curseCast: dotaSound('Hero_WitchDoctor.Maledict_Cast', 'Abrams.Melee.Swing'),
  curseTick: dotaSound('Hero_WitchDoctor.Maledict_Tick', 'Damage.Send.Crit'),
  ward: declare('models/heroes/witchdoctor/witchdoctor_ward.vmdl'),
  glow: dotaOnly('particles/units/heroes/hero_witchdoctor/witchdoctor_deathward_glow.vpcf'),
  skull: dotaFx('particles/units/heroes/hero_witchdoctor/witchdoctor_ward_attack.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  skullBurst: dotaOnly('particles/units/heroes/hero_witchdoctor/witchdoctor_ward_attack_explosion.vpcf'),
  build: dotaSound('Hero_WitchDoctor.Death_WardBuild', 'Abrams.Melee.Swing', 'ult'),
  wardShot: dotaSound('Hero_WitchDoctor_Ward.Attack', ''),
  wardHit: dotaSound('Hero_WitchDoctor_Ward.ProjectileImpact', ''),
}

/** caskFrom bounces the cask from `from` to f, stuns it, then on to the next enemy (n bounces left). */
function caskFrom(a: Act, from: Vector, f: Fighter, n: number, done: Set<Fighter>): void {
  done.add(f)
  a.battle.bolt(wdFx.cask, from, f, 1000, () => {
    a.fx(wdFx.caskBurst, f.chest(), { points: { 3: f.chest() }, seconds: 2 })
    a.sound(f.entity, wdFx.caskBounce)
    a.battle.hit(f, from, { stun: 1 })
    const next = a.battle.enemiesOf(a.me).filter((e) => !done.has(e) && distance(e.pos, f.pos) < 600)[0]
    if (n > 1 && next) caskFrom(a, f.chest(), next, n - 1, done)
  })
}

const witchdoctor: Kit = {
  spells: [
    {
      spell: 'paralyzing_cask',
      anim: 'paralyzing_cask_anim',
      lands: 0.8,
      run(a) {
        a.later(0.3, () => {
          a.sound(a.me.entity, wdFx.caskCast)
          caskFrom(a, a.me.hand(), a.foe, 4, new Set())
        })
      },
    },
    {
      spell: 'maledict',
      anim: 'maledict_anim',
      seconds: 1.0,
      lands: 1.9,
      run(a) {
        a.later(0.35, () => {
          const at = a.foe.pos
          a.fx(wdFx.curse, at, { points: { 1: radius(230) }, seconds: 2 })
          a.sound(a.me.entity, wdFx.curseCast)
          const cursed = a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, at) < 260)
          for (const e of cursed) a.fx(wdFx.cursed, e.pos, { parent: e.entity, seconds: 3.5 })
          // The burst: the curse takes its due.
          a.later(1.6, () => {
            for (const e of cursed.filter((e) => e.alive)) {
              a.fx(wdFx.curseBurst, e.pos, { parent: e.entity, points: { 1: e.pos }, seconds: 1.5 })
              a.sound(e.entity, wdFx.curseTick)
              a.battle.hit(e)
            }
          })
        })
      },
    },
  ],
  finisher: {
    spell: 'death_ward',
    anim: 'death_ward_anim',
    loop: true,
    seconds: 2.6,
    lands: 2.3,
    run(a) {
      // The ward rises beside him and spits skulls at his foe while he dances.
      const side = rotateFlat(toward(a.me, a.foe), 50)
      const at = add(a.me.pos, scale(side, 110))
      const ward = a.battle.prop(wdFx.ward, at, yawOf(toward(a.me, a.foe)), { seconds: 2.8 })
      const e = ward?.entity()
      if (e !== undefined) a.fx(wdFx.glow, at, { follow: { 2: e }, seconds: 2.8 })
      a.sound(a.me.entity, wdFx.build)
      const top = up(at, 90)
      for (let t = 0.4; t <= 2.0; t += 0.32) {
        a.later(t, () => {
          if (!a.foe.alive) return
          a.soundAt(top, wdFx.wardShot)
          a.battle.bolt(wdFx.skull, top, a.foe, 1100, () => {
            a.fx(wdFx.skullBurst, a.foe.chest(), { points: { 3: a.foe.chest() }, seconds: 1.5 })
            a.sound(a.foe.entity, wdFx.wardHit)
            a.battle.hit(a.foe, at)
          })
        })
      }
    },
  },
}

// ---------------------------------------------------------------- Marci
const marciFx = {
  grab: dotaFx('particles/units/heroes/hero_marci/marci_grapple.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  land: dotaOnly('particles/units/heroes/hero_marci/marci_dispose_land_aoe.vpcf'),
  dazed: dotaOnly('particles/units/heroes/hero_marci/marci_dispose_debuff.vpcf'),
  grabCast: dotaSound('Hero_Marci.Grapple.Cast', 'Abrams.Melee.Swing'),
  grabLand: dotaSound('Hero_Marci.Grapple.Impact', 'Damage.Send.Crit'),
  streak: dotaFx('particles/units/heroes/hero_marci/marci_rebound_charge_projectile.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  impact: dotaOnly('particles/units/heroes/hero_marci/marci_rebound_bounce_impact.vpcf'),
  leap: dotaSound('Hero_Marci.Rebound.Cast', 'Abrams.Melee.Swing'),
  leapLand: dotaSound('Hero_Marci.Rebound.Impact', 'Damage.Send.Crit'),
  fury: dotaFx('particles/units/heroes/hero_marci/marci_unleash_cast.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  furyHands: dotaOnly('particles/units/heroes/hero_marci/marci_unleash_buff.vpcf'),
  pulse: dotaOnly('particles/units/heroes/hero_marci/marci_unleash_pulse.vpcf'),
  unleash: dotaSound('Hero_Marci.Unleash.Cast', 'Abrams.Melee.Swing', 'ult'),
  pulseSound: dotaSound('Hero_Marci.Unleash.Pulse', 'Damage.Send.Crit'),
}

const marci: Kit = {
  spells: [
    {
      spell: 'dispose',
      anim: 'marci_cast_grapple_alt_stationary',
      close: true,
      seconds: 1.3,
      lands: 0.95,
      run(a) {
        // She grabs her foe and hurls it over her shoulder.
        const behind = add(a.me.pos, scale(toward(a.foe, a.me), 260))
        a.later(0.25, () => {
          const follow: Record<number, number> = {}
          if (a.me.entity !== undefined) follow[1] = a.me.entity
          if (a.foe.entity !== undefined) follow[2] = a.foe.entity
          a.fx(marciFx.grab, a.foe.pos, { follow, seconds: 1 })
          a.sound(a.me.entity, marciFx.grabCast)
          a.battle.hit(a.foe, a.me.pos, { lift: { height: 190, seconds: 0.7, land: behind } })
        })
        a.later(0.95, () => {
          a.fx(marciFx.land, behind, { seconds: 2 })
          a.soundAt(behind, marciFx.grabLand)
          for (const e of a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, behind) < 260)) {
            a.fx(marciFx.dazed, e.pos, { parent: e.entity, seconds: 2.5 })
            a.battle.hit(e, behind)
          }
        })
      },
    },
    {
      spell: 'rebound',
      anim: 'marci_cast_companion_lunge_leap',
      seconds: 1.0,
      lands: 0.45,
      run(a) {
        // She bounds through the air and comes down on her foe.
        const to = add(a.foe.pos, scale(toward(a.foe, a.me), 70))
        const d = sub(to, a.me.pos)
        a.fx(marciFx.streak, a.me.pos, { points: { 1: scale({ x: d.x, y: d.y, z: 0 }, 1 / 0.4) }, seconds: 0.5 })
        a.sound(a.me.entity, marciFx.leap)
        a.battle.hit(a.me, undefined, { lift: { height: 160, seconds: 0.4, land: to } })
        a.later(0.45, () => {
          a.me.face(a.foe.pos)
          a.fx(marciFx.impact, to, { points: { 1: to, 10: to }, seconds: 2 })
          a.soundAt(to, marciFx.leapLand)
          for (const e of a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, to) < 300)) a.battle.hit(e, to, { stun: 1.7 })
        })
      },
    },
  ],
  finisher: {
    spell: 'unleash',
    anim: 'marci_cast_unleash',
    close: true,
    seconds: 2.4,
    lands: 2.0,
    run(a) {
      // A flurry of five, the last one a pulse that throws her foe back.
      a.fx(marciFx.fury, a.me.pos, { parent: a.me.entity, seconds: 1.5 })
      a.fx(marciFx.furyHands, a.me.pos, { parent: a.me.entity, seconds: 2.5 })
      a.sound(a.me.entity, marciFx.unleash)
      const blows = ['marci_unleash_fury_attack_a', 'marci_unleash_fury_attack_b', 'marci_unleash_fury_attack_a', 'marci_unleash_fury_attack_b']
      blows.forEach((anim, i) => {
        a.later(0.6 + i * 0.3, () => {
          a.me.puppet?.play(anim, 0.3, a.battle.time)
          a.battle.hit(a.foe, a.me.pos)
        })
      })
      a.later(1.85, () => a.me.puppet?.play('marci_unleash_fury_pulse', 0.5, a.battle.time))
      a.later(2.0, () => {
        a.fx(marciFx.pulse, a.foe.pos, { points: { 1: radius(400) }, seconds: 1.5 })
        a.sound(a.foe.entity, marciFx.pulseSound)
        for (const e of a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, a.foe.pos) < 400)) a.battle.hit(e, a.me.pos)
      })
    },
  },
}

// ---------------------------------------------------------------- Arc Warden
const awFx = {
  flux: dotaFx('particles/units/heroes/hero_arc_warden/arc_warden_flux_cast.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  fluxed: dotaOnly('particles/units/heroes/hero_arc_warden/arc_warden_flux_tgt.vpcf'),
  fluxCast: dotaSound('Hero_ArcWarden.Flux.Cast', 'Abrams.Melee.Swing'),
  fluxHit: dotaSound('Hero_ArcWarden.Flux.Target', ''),
  wraith: dotaFx('particles/units/heroes/hero_arc_warden/arc_warden_wraith.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  wraithFly: dotaOnly('particles/units/heroes/hero_arc_warden/arc_warden_wraith_prj.vpcf'),
  wraithCast: dotaSound('Hero_ArcWarden.SparkWraith.Cast', 'Abrams.Melee.Swing'),
  wraithWake: dotaSound('Hero_ArcWarden.SparkWraith.Activate', ''),
  wraithHit: dotaSound('Hero_ArcWarden.SparkWraith.Damage', 'Damage.Send.Crit'),
  split: dotaFx('particles/units/heroes/hero_arc_warden/arc_warden_tempest_cast.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  double: dotaSound('Hero_ArcWarden.TempestDouble', 'Abrams.Melee.Swing', 'ult'),
  shot: dotaFx('particles/units/heroes/hero_arc_warden/arc_warden_base_attack.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  shotSound: dotaSound('Hero_ArcWarden.Attack', ''),
  shotHit: dotaSound('Hero_ArcWarden.ProjectileImpact', ''),
}

/** wraithAt raises a Spark Wraith at `at` that streaks into f after wake seconds. */
function wraithAt(a: Act, at: Vector, f: Fighter, wake: number): void {
  const shown = a.fx(awFx.wraith, at, { points: { 1: radius(375), 3: at }, seconds: wake + 0.2 })
  a.later(wake, () => {
    shown?.remove()
    a.soundAt(at, awFx.wraithWake)
    a.battle.bolt(awFx.wraithFly, up(at, 60), f, 900, () => {
      a.sound(f.entity, awFx.wraithHit)
      a.battle.hit(f, at, { stun: 0.6 })
    })
  })
}

const arcWarden: Kit = {
  spells: [
    {
      spell: 'flux',
      anim: 'aw_cast1_flux',
      lands: 0.4,
      run(a) {
        a.later(0.3, () => {
          const follow: Record<number, number> = {}
          if (a.foe.entity !== undefined) follow[1] = a.foe.entity
          if (a.me.entity !== undefined) follow[3] = a.me.entity
          a.fx(awFx.flux, a.me.pos, { follow, seconds: 1 })
          a.fx(awFx.fluxed, a.foe.pos, { parent: a.foe.entity, ...(a.foe.entity !== undefined ? { follow: { 2: a.foe.entity } } : {}), seconds: 4 })
          a.sound(a.me.entity, awFx.fluxCast)
          a.sound(a.foe.entity, awFx.fluxHit)
          a.battle.hit(a.foe, a.me.pos)
        })
      },
    },
    {
      spell: 'spark_wraith',
      anim: 'aw_cast3_spark_wraith',
      lands: 1.4,
      run(a) {
        a.later(0.3, () => {
          a.sound(a.me.entity, awFx.wraithCast)
          wraithAt(a, near(a.foe, 120), a.foe, 1.0)
        })
      },
    },
  ],
  finisher: {
    spell: 'tempest_double',
    anim: 'aw_cast4_tempest_double',
    seconds: 2.4,
    lands: 2.1,
    run(a) {
      // He splits in two; both shoot and both call wraiths on his foe.
      const at = add(a.me.pos, scale(rotateFlat(toward(a.me, a.foe), 70), 130))
      a.later(0.3, () => {
        a.fx(awFx.split, at, { points: { 3: at }, seconds: 2 })
        a.sound(a.me.entity, awFx.double)
        const copy = a.battle.prop(dotaModels.arc_warden.resource, at, yawOf(sub(a.foe.pos, at)), { seconds: 2.4, color: 0x7fb8ff })
        const e = copy?.entity()
        if (e !== undefined) playLoop(e, 'aw_attack')
        wraithAt(a, near(a.foe, 100), a.foe, 0.9)
        for (const t of [0.4, 1.0, 1.6]) {
          a.later(t, () => {
            if (!a.foe.alive) return
            a.soundAt(at, awFx.shotSound)
            a.battle.bolt(awFx.shot, up(at, 70), a.foe, 900, () => {
              a.sound(a.foe.entity, awFx.shotHit)
              a.battle.hit(a.foe, at)
            }, { cp4: true })
          })
        }
        for (const t of [0.7, 1.3]) a.later(t, () => a.battle.attack(a.me, a.foe))
      })
    },
  },
}

// ---------------------------------------------------------------- Abaddon
const abaddonFx = {
  coil: dotaFx('particles/units/heroes/hero_abaddon/abaddon_death_coil.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  coilBurst: dotaOnly('particles/units/heroes/hero_abaddon/abaddon_death_coil_explosion.vpcf'),
  coilCast: dotaSound('Hero_Abaddon.DeathCoil.Cast', 'Abrams.Melee.Swing'),
  coilHit: dotaSound('Hero_Abaddon.DeathCoil.Target', 'Damage.Send.Crit'),
  shell: dotaFx('particles/units/heroes/hero_abaddon/abaddon_aphotic_shield.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  shellBurst: dotaOnly('particles/units/heroes/hero_abaddon/abaddon_aphotic_shield_explosion.vpcf'),
  shellCast: dotaSound('Hero_Abaddon.AphoticShield.Cast', 'Abrams.Melee.Swing'),
  shellBreak: dotaSound('Hero_Abaddon.AphoticShield.Destroy', 'Damage.Send.Crit'),
  borrowed: dotaFx('particles/units/heroes/hero_abaddon/abaddon_borrowed_time.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  borrowedSound: dotaSound('Hero_Abaddon.BorrowedTime', 'Abrams.Melee.Swing', 'ult'),
}

function coilAt(a: Act, f: Fighter): void {
  a.sound(a.me.entity, abaddonFx.coilCast)
  a.battle.bolt(abaddonFx.coil, a.me.chest(), f, 1300, () => {
    a.fx(abaddonFx.coilBurst, f.chest(), { points: { 1: f.chest() }, seconds: 1.5 })
    a.sound(f.entity, abaddonFx.coilHit)
    a.battle.hit(f, a.me.pos)
  })
}

const abaddon: Kit = {
  spells: [
    {
      spell: 'mist_coil',
      anim: 'death_coil_anim',
      lands: 0.7,
      run(a) {
        a.later(0.3, () => coilAt(a, a.foe))
      },
    },
    {
      spell: 'aphotic_shield',
      anim: 'shield_cast_anim',
      lands: 1.8,
      run(a) {
        // Wrapped in the shield; it soaks a moment, then bursts on everyone near.
        a.later(0.25, () => {
          a.fx(abaddonFx.shell, a.me.pos, { parent: a.me.entity, points: { 1: radius(80) }, seconds: 1.6 })
          a.sound(a.me.entity, abaddonFx.shellCast)
        })
        a.later(1.8, () => {
          a.fx(abaddonFx.shellBurst, a.me.pos, { points: { 5: a.me.pos }, seconds: 2 })
          a.sound(a.me.entity, abaddonFx.shellBreak)
          for (const e of a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, a.me.pos) < 675)) a.battle.hit(e, a.me.pos)
        })
      },
    },
  ],
  finisher: {
    spell: 'borrowed_time',
    anim: 'borrow_time_cast',
    close: true,
    seconds: 2.2,
    lands: 1.9,
    run(a) {
      // Unkillable, he trades blows, then a last coil.
      a.fx(abaddonFx.borrowed, a.me.pos, { parent: a.me.entity, seconds: 2.4 })
      a.sound(a.me.entity, abaddonFx.borrowedSound)
      a.later(0.5, () => a.battle.attack(a.me, a.foe))
      a.later(1.1, () => a.battle.attack(a.me, a.foe))
      a.later(1.6, () => {
        a.me.puppet?.play('death_coil_anim', 0.5, a.battle.time)
        coilAt(a, a.foe)
      })
    },
  },
}

// ---------------------------------------------------------------- Alchemist
const alchFx = {
  pool: dotaFx('particles/units/heroes/hero_alchemist/alchemist_acid_spray.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  sprayed: dotaOnly('particles/units/heroes/hero_alchemist/alchemist_acid_spray_debuff.vpcf'),
  spray: dotaSound('Hero_Alchemist.AcidSpray', 'Abrams.Melee.Swing'),
  timer: dotaOnly('particles/units/heroes/hero_alchemist/alchemist_unstable_concoction_timer.vpcf'),
  brew: dotaFx('particles/units/heroes/hero_alchemist/alchemist_unstable_concoction_projectile.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  blast: dotaOnly('particles/units/heroes/hero_alchemist/alchemist_unstable_concoction_explosion.vpcf'),
  fuse: dotaSound('Hero_Alchemist.UnstableConcoction.Fuse', ''),
  throw: dotaSound('Hero_Alchemist.UnstableConcoction.Throw', 'Abrams.Melee.Swing'),
  stunned: dotaSound('Hero_Alchemist.UnstableConcoction.Stun', 'Damage.Send.Crit'),
  rage: dotaFx('particles/units/heroes/hero_alchemist/alchemist_chemical_rage.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  rageCast: dotaSound('Hero_Alchemist.ChemicalRage.Cast', 'Abrams.Melee.Swing', 'ult'),
  rageHit: dotaSound('Hero_Alchemist.ChemicalRage.Attack', 'Damage.Send.Crit'),
}

const alchemist: Kit = {
  spells: [
    {
      spell: 'acid_spray',
      anim: 'ability1_anim',
      lands: 0.5,
      run(a) {
        a.later(0.3, () => {
          const at = a.foe.pos
          a.fx(alchFx.pool, at, { points: { 1: radius(500) }, seconds: 4 })
          a.sound(a.me.entity, alchFx.spray)
          for (const t of [0.2, 1.0, 1.8]) {
            a.later(t, () => {
              for (const e of a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, at) < 500)) {
                a.fx(alchFx.sprayed, e.pos, { parent: e.entity, seconds: 0.9 })
                a.battle.hit(e)
              }
            })
          }
        })
      },
    },
    {
      spell: 'unstable_concoction',
      anim: 'ability_2_gesture',
      seconds: 1.8,
      lands: 1.6,
      run(a) {
        // He brews a moment (the timer ticks over him), then throws.
        a.fx(alchFx.timer, a.me.pos, { parent: a.me.entity, points: { 1: { x: 0, y: 1, z: 0 }, 2: x(2) }, seconds: 1.2 })
        a.sound(a.me.entity, alchFx.fuse)
        a.later(1.2, () => {
          a.me.puppet?.play('gesture_abil2_end', 0.4, a.battle.time)
          a.sound(a.me.entity, alchFx.throw)
          a.battle.bolt(alchFx.brew, a.me.hand(), a.foe, 1100, () => {
            const at = a.foe.pos
            a.fx(alchFx.blast, at, { points: { 3: at }, seconds: 2 })
            a.soundAt(at, alchFx.stunned)
            for (const e of a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, at) < 250)) a.battle.hit(e, at, { stun: 2 })
          })
        })
      },
    },
  ],
  finisher: {
    spell: 'chemical_rage',
    anim: 'cast_berserk_potion_chemical_rage',
    close: true,
    seconds: 2.4,
    lands: 2.1,
    run(a) {
      // The ogre drinks and goes berserk: a rain of rage blows.
      a.fx(alchFx.rage, a.me.pos, { parent: a.me.entity, points: { 1: a.me.pos }, seconds: 3 })
      a.sound(a.me.entity, alchFx.rageCast)
      const blows = ['ability_4_attack1_anim', 'ability_4_attack2_anim', 'ability_4_attack3_anim', 'ability_4_attack1_anim']
      blows.forEach((anim, i) => {
        a.later(0.8 + i * 0.4, () => {
          a.me.puppet?.play(anim, 0.4, a.battle.time)
          a.sound(a.foe.entity, alchFx.rageHit)
          a.battle.hit(a.foe, a.me.pos)
        })
      })
    },
  },
}

// ---------------------------------------------------------------- Anti-Mage
const amFx = {
  out: dotaFx('particles/units/heroes/hero_antimage/antimage_blink_start.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  into: dotaOnly('particles/units/heroes/hero_antimage/antimage_blink_end.vpcf'),
  blinkOut: dotaSound('Hero_Antimage.Blink_out', 'Haze.Smoke.Bomb.Cast'),
  blinkIn: dotaSound('Hero_Antimage.Blink_in', ''),
  burn: dotaFx('particles/units/heroes/hero_antimage/antimage_manabreak_slow.vpcf', 'particles/abilities/melee/melee_impact_heavy.vpcf'),
  burnSound: dotaSound('Hero_Antimage.ManaBreak', ''),
  void: dotaFx('particles/units/heroes/hero_antimage/antimage_manavoid.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
  voidCast: dotaSound('Hero_Antimage.ManaVoidCast', 'Abrams.Melee.Swing', 'ult'),
  voidBlast: dotaSound('Hero_Antimage.ManaVoid', 'Damage.Send.Crit', 'ult'),
}

const antimage: Kit = {
  spells: [
    {
      spell: 'blink',
      anim: 'blink_anim',
      seconds: 1.2,
      lands: 0.9,
      run(a) {
        // Gone, and at his foe's back, glaives already swinging.
        a.later(0.15, () => {
          a.fx(amFx.out, a.me.pos, { points: { 1: a.me.pos }, seconds: 1.5 })
          a.soundAt(a.me.pos, amFx.blinkOut)
          const to = add(a.foe.pos, scale(toward(a.me, a.foe), 90))
          a.battle.teleport(a.me, to, a.foe.pos)
          a.fx(amFx.into, a.me.pos, { points: { 1: a.me.pos }, seconds: 1.5 })
          a.sound(a.me.entity, amFx.blinkIn)
        })
        a.later(0.5, () => a.battle.attack(a.me, a.foe))
      },
    },
    {
      spell: 'mana_break',
      anim: attackAnim('antimage'),
      close: true,
      seconds: 1.5,
      lands: 0.3,
      run(a) {
        // Three quick cuts, each burning mana off the foe.
        for (const t of [0.1, 0.55, 1.0]) {
          a.later(t, () => {
            a.battle.attack(a.me, a.foe)
            a.later(0.2, () => {
              a.fx(amFx.burn, a.foe.pos, { parent: a.foe.entity, points: { 1: a.foe.pos }, seconds: 1 })
              a.sound(a.foe.entity, amFx.burnSound)
            })
          })
        }
      },
    },
  ],
  finisher: {
    spell: 'mana_void',
    anim: 'cast_mana_void',
    seconds: 1.2,
    lands: 0.45,
    run(a) {
      a.sound(a.me.entity, amFx.voidCast)
      a.later(0.4, () => {
        const at = a.foe.pos
        a.fx(amFx.void, at, { points: { 1: radius(500) }, seconds: 2 })
        a.sound(a.foe.entity, amFx.voidBlast)
        a.battle.hit(a.foe, a.me.pos, { stun: 0.3 })
        for (const e of a.battle.enemiesOf(a.me).filter((e) => e !== a.foe && distance(e.pos, at) < 500)) a.battle.hit(e, at)
      })
    },
  },
}

// ---------------------------------------------------------------- Bane
const baneFx = {
  enfeeble: dotaFx('particles/units/heroes/hero_bane/bane_enfeeble.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  enfeebleCast: dotaSound('Hero_Bane.Enfeeble.Cast', 'Abrams.Melee.Swing'),
  enfeebleHit: dotaSound('Hero_Bane.Enfeeble', ''),
  dream: dotaFx('particles/units/heroes/hero_bane/bane_nightmare.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  dreamSound: dotaSound('Hero_Bane.Nightmare', 'Abrams.Melee.Swing'),
  dreamEnd: dotaSound('Hero_Bane.Nightmare.End', ''),
  grip: dotaFx('particles/units/heroes/hero_bane/bane_fiends_grip.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  gripCast: dotaSound('Hero_Bane.FiendsGrip.Cast', 'Abrams.Melee.Swing', 'ult'),
  gripLoop: dotaSound('Hero_Bane.FiendsGrip', '', 'ult'),
}

const bane: Kit = {
  spells: [
    {
      spell: 'enfeeble',
      anim: 'enfeeble_anim',
      lands: 0.35,
      run(a) {
        a.later(0.3, () => {
          a.fx(baneFx.enfeeble, a.foe.pos, { parent: a.foe.entity, points: { 1: a.foe.pos }, seconds: 3 })
          a.sound(a.me.entity, baneFx.enfeebleCast)
          a.sound(a.foe.entity, baneFx.enfeebleHit)
          a.battle.hit(a.foe, a.me.pos)
        })
      },
    },
    {
      spell: 'nightmare',
      anim: 'nightmare_anim',
      lands: 0.4,
      run(a) {
        a.later(0.35, () => {
          a.fx(baneFx.dream, a.foe.pos, { parent: a.foe.entity, points: { 1: a.foe.pos }, seconds: 2.6 })
          a.sound(a.me.entity, baneFx.dreamSound)
          a.battle.stun(a.foe, 2.6)
          a.later(2.6, () => a.foe.alive && a.sound(a.foe.entity, baneFx.dreamEnd))
        })
      },
    },
  ],
  finisher: {
    spell: 'fiends_grip',
    anim: 'fiends_grip_loop_anim',
    loop: true,
    seconds: 2.6,
    lands: 2.4,
    run(a) {
      // Held in the fiend's hands, wrung out.
      a.fx(baneFx.grip, a.foe.pos, { parent: a.foe.entity, ...(a.foe.entity !== undefined ? { follow: { 2: a.foe.entity } } : {}), seconds: 2.6 })
      a.sound(a.me.entity, baneFx.gripCast)
      a.sound(a.foe.entity, baneFx.gripLoop)
      a.battle.stun(a.foe, 2.6)
      for (const t of [0.5, 1.0, 1.5, 2.0]) a.later(t, () => a.battle.hit(a.foe))
    },
  },
}

// ---------------------------------------------------------------- Batrider
const batFx = {
  napalm: dotaFx('particles/units/heroes/hero_batrider/batrider_stickynapalm_impact.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
  oiled: dotaOnly('particles/units/heroes/hero_batrider/batrider_stickynapalm_debuff.vpcf'),
  napalmCast: dotaSound('Hero_Batrider.StickyNapalm.Cast', 'Abrams.Melee.Swing'),
  napalmHit: dotaSound('Hero_Batrider.StickyNapalm.Impact', ''),
  bottle: dotaFx('particles/units/heroes/hero_batrider/batrider_flamebreak.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  blast: dotaOnly('particles/units/heroes/hero_batrider/batrider_flamebreak_explosion.vpcf'),
  burning: dotaOnly('particles/units/heroes/hero_batrider/batrider_flamebreak_debuff.vpcf'),
  breakCast: dotaSound('Hero_Batrider.Flamebreak', 'Abrams.Melee.Swing'),
  breakHit: dotaSound('Hero_Batrider.Flamebreak.Impact', 'Damage.Send.Crit'),
  rope: dotaFx('particles/units/heroes/hero_batrider/batrider_flaming_lasso.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  lasso: dotaSound('Hero_Batrider.FlamingLasso.Cast', 'Abrams.Melee.Swing', 'ult'),
  lassoLoop: dotaSound('Hero_Batrider.FlamingLasso.Loop', ''),
}

const batrider: Kit = {
  spells: [
    {
      spell: 'sticky_napalm',
      anim: 'napalm_anim',
      lands: 0.35,
      run(a) {
        a.later(0.3, () => {
          const at = a.foe.pos
          a.fx(batFx.napalm, at, { points: { 1: radius(375), 3: at }, seconds: 2 })
          a.sound(a.me.entity, batFx.napalmCast)
          a.soundAt(at, batFx.napalmHit)
          for (const e of a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, at) < 375)) {
            a.fx(batFx.oiled, e.pos, { parent: e.entity, seconds: 4 })
            a.battle.hit(e, at)
          }
        })
      },
    },
    {
      spell: 'flamebreak',
      anim: 'flamebreak_anim',
      lands: 0.9,
      run(a) {
        a.later(0.3, () => {
          const from = a.me.hand()
          const at = a.foe.pos
          const d = sub(at, from)
          const travel = Math.max(0.2, Math.hypot(d.x, d.y) / 1300)
          a.fx(batFx.bottle, from, { points: { 1: scale({ x: d.x, y: d.y, z: 0 }, 1 / travel) }, seconds: travel })
          a.sound(a.me.entity, batFx.breakCast)
          a.later(travel, () => {
            a.fx(batFx.blast, at, { points: { 3: at, 5: at }, seconds: 2 })
            a.soundAt(at, batFx.breakHit)
            for (const e of a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, at) < 400)) {
              a.fx(batFx.burning, e.pos, { parent: e.entity, seconds: 3 })
              a.battle.hit(e, at, { lift: { height: 60, seconds: 0.4, land: add(e.pos, scale(flat(sub(e.pos, at)), 150)) } })
            }
          })
        })
      },
    },
  ],
  finisher: {
    spell: 'flaming_lasso',
    anim: 'lasso_start_anim',
    close: true,
    seconds: 2.3,
    lands: 2.1,
    run(a) {
      // Roped, and dragged behind him as he flies off.
      a.later(0.3, () => {
        const follow: Record<number, number> = {}
        if (a.foe.entity !== undefined) follow[1] = a.foe.entity
        a.fx(batFx.rope, a.me.pos, { parent: a.me.entity, follow, seconds: 2 })
        a.sound(a.me.entity, batFx.lasso)
        a.sound(a.foe.entity, batFx.lassoLoop)
        a.battle.stun(a.foe, 2)
        const away = scale(toward(a.foe, a.me), 380)
        a.battle.walk(a.me, add(a.me.pos, away), 300)
        a.battle.walk(a.foe, add(a.me.pos, scale(away, 0.7)), 300)
        for (const t of [0.6, 1.1, 1.6]) a.later(t, () => a.battle.hit(a.foe))
      })
    },
  },
}

// ---------------------------------------------------------------- Beastmaster
const bmFx = {
  axe: dotaFx('particles/units/heroes/hero_beastmaster/beastmaster_wildaxe.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  cut: dotaOnly('particles/units/heroes/hero_beastmaster/beastmaster_wildaxes_hit.vpcf'),
  axes: dotaSound('Hero_Beastmaster.Wild_Axes', 'Abrams.Melee.Swing'),
  axeHit: dotaSound('Hero_Beastmaster.Wild_Axes_Damage', 'Damage.Send.Crit'),
  boar: declare(dotaModels.beastmaster_beast.resource),
  call: dotaFx('particles/units/heroes/hero_beastmaster/beastmaster_call_boar.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  callSound: dotaSound('Hero_Beastmaster.Call.Boar', 'Abrams.Melee.Swing'),
  spit: dotaFx('particles/units/heroes/hero_beastmaster/beastmaster_boar_attack.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  roar: dotaFx('particles/units/heroes/hero_beastmaster/beastmaster_primal_roar.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
  roared: dotaOnly('particles/units/heroes/hero_beastmaster/beastmaster_primal_target.vpcf'),
  roarSound: dotaSound('Hero_Beastmaster.Primal_Roar', 'Abrams.Melee.Swing', 'ult'),
}

const beastmaster: Kit = {
  spells: [
    {
      spell: 'wild_axes',
      anim: 'cast1_wild_axes_start_anim',
      seconds: 1.4,
      lands: 0.6,
      run(a) {
        // Two axes bow out past his foe and swing home.
        a.later(0.25, () => {
          a.sound(a.me.entity, bmFx.axes)
          const start = up(a.me.pos, 60)
          const end = up(add(a.foe.pos, scale(toward(a.me, a.foe), 150)), 60)
          const line = sub(end, start)
          const side = rotateFlat(flat(line), 90)
          const out = Math.max(0.35, Math.hypot(line.x, line.y) / 1300)
          for (const sign of [1, -1]) {
            const shown = a.fx(bmFx.axe, start, { seconds: out * 2 + 0.1 })
            const cut = new Set<Fighter>()
            const began = a.battle.time
            a.battle.move((now) => {
              const s = now - began
              const k = s < out ? s / out : Math.max(0, 1 - (s - out) / out)
              const bow = sign * 220 * Math.sin(Math.PI * k) * (s < out ? 1 : -1)
              const here = add(add(start, scale(line, k)), scale(side, bow))
              shown?.move(here)
              for (const e of a.battle.enemiesOf(a.me).filter((e) => !cut.has(e) && distance(e.pos, here) < 150)) {
                cut.add(e)
                a.fx(bmFx.cut, e.chest(), { points: { 1: e.chest() }, seconds: 1.2 })
                a.sound(e.entity, bmFx.axeHit)
                a.battle.hit(e, here)
              }
              return s < out * 2
            })
          }
        })
      },
    },
    {
      spell: 'summon_razorback',
      anim: 'cast2_call_boar',
      seconds: 1.6,
      lands: 1.3,
      run(a) {
        // His boar bursts out beside him and spits at the foe.
        const at = add(a.me.pos, scale(rotateFlat(toward(a.me, a.foe), -60), 120))
        a.later(0.3, () => {
          a.fx(bmFx.call, at, { seconds: 2 })
          a.sound(a.me.entity, bmFx.callSound)
          const boar = a.battle.prop(bmFx.boar, at, yawOf(sub(a.foe.pos, at)), { seconds: 2.6 })
          const e = boar?.entity()
          if (e !== undefined) playLoop(e, 'beast_attack')
          for (const t of [0.4, 1.0]) {
            a.later(t, () => a.battle.bolt(bmFx.spit, up(at, 40), a.foe, 1500, () => a.battle.hit(a.foe, at)))
          }
        })
      },
    },
  ],
  finisher: {
    spell: 'primal_roar',
    anim: 'cast4_primal_roar_anim',
    seconds: 1.4,
    lands: 0.6,
    run(a) {
      a.later(0.5, () => {
        const from = a.me.pos
        const to = a.foe.pos
        a.fx(bmFx.roar, from, { points: { 1: to }, seconds: 2 })
        a.fx(bmFx.roared, to, { parent: a.foe.entity, points: { 1: to, 2: to }, seconds: 2 })
        a.sound(a.me.entity, bmFx.roarSound)
        a.battle.hit(a.foe, from, { stun: 3 })
        const dir = toward(a.me, a.foe)
        for (const e of a.battle.enemiesOf(a.me).filter((e) => e !== a.foe)) {
          const off = sub(e.pos, from)
          const along = off.x * dir.x + off.y * dir.y
          const across = off.x * dir.y - off.y * dir.x
          if (along < 0 || along > distance(from, to) || Math.abs(across) > 150) continue
          // Shoved out of the roar's way.
          const shove = scale(rotateFlat(dir, across >= 0 ? -90 : 90), 220)
          a.battle.hit(e, from, { lift: { height: 70, seconds: 0.5, land: add(e.pos, shove) } })
        }
      })
    },
  },
}

// ---------------------------------------------------------------- Bloodseeker
const bsFx = {
  rage: dotaFx('particles/units/heroes/hero_bloodseeker/bloodseeker_bloodrage.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  rageSound: dotaSound('hero_bloodseeker.bloodRage', 'Abrams.Melee.Swing'),
  ring: dotaFx('particles/units/heroes/hero_bloodseeker/bloodseeker_bloodritual_ring.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  burst: dotaOnly('particles/units/heroes/hero_bloodseeker/bloodseeker_bloodritual_explode.vpcf'),
  riteCast: dotaSound('Hero_Bloodseeker.BloodRite.Cast', 'Abrams.Melee.Swing'),
  rite: dotaSound('hero_bloodseeker.bloodRite', 'Damage.Send.Crit'),
  bleed: dotaFx('particles/units/heroes/hero_bloodseeker/bloodseeker_rupture.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  nuke: dotaOnly('particles/units/heroes/hero_bloodseeker/bloodseeker_rupture_nuke.vpcf'),
  ruptureCast: dotaSound('hero_bloodseeker.rupture.cast', 'Abrams.Melee.Swing', 'ult'),
  rupture: dotaSound('hero_bloodseeker.rupture', 'Damage.Send.Crit'),
}

const bloodSeeker: Kit = {
  spells: [
    {
      spell: 'bloodrage',
      anim: 'cast1_bloodrage_self',
      seconds: 1.2,
      close: true,
      lands: 0.7,
      run(a) {
        // He works himself into a rage and cuts into his foe.
        a.fx(bsFx.rage, a.me.pos, { parent: a.me.entity, seconds: 4 })
        a.sound(a.me.entity, bsFx.rageSound)
        a.later(0.7, () => a.battle.attack(a.me, a.foe))
      },
    },
    {
      spell: 'blood_rite',
      anim: 'cast2_bloodbath_anim',
      seconds: 1.2,
      lands: 2.6,
      run(a) {
        // A circle of blood under his foe; 2.6 s later it bursts.
        const at = a.foe.pos
        a.fx(bsFx.ring, at, { points: { 1: x(300), 3: at }, seconds: 2.9 })
        a.sound(a.me.entity, bsFx.riteCast)
        a.soundAt(at, bsFx.rite)
        a.later(2.6, () => {
          a.fx(bsFx.burst, at, { points: { 1: x(300), 3: at }, seconds: 2 })
          if (distance(a.foe.pos, at) < 320) a.battle.hit(a.foe, at, { stun: 0.6 })
        })
      },
    },
  ],
  finisher: {
    spell: 'rupture',
    anim: 'cast4_rupture_anim',
    seconds: 1.4,
    lands: 1.2,
    run(a) {
      // Its skin tears; every step it takes bleeds it.
      a.later(0.3, () => {
        a.fx(bsFx.nuke, a.foe.chest(), { parent: a.foe.entity, seconds: 1.5 })
        a.fx(bsFx.bleed, a.foe.pos, { parent: a.foe.entity, seconds: 3 })
        a.sound(a.me.entity, bsFx.ruptureCast)
        a.sound(a.foe.entity, bsFx.rupture)
        a.battle.hit(a.foe, a.me.pos)
        a.battle.walk(a.foe, near(a.foe, 160), 200)
      })
      a.later(1.2, () => a.battle.hit(a.foe, a.me.pos, { stun: 0.5 }))
    },
  },
}

// ---------------------------------------------------------------- Bounty Hunter
const bhFx = {
  star: dotaFx('particles/units/heroes/hero_bounty_hunter/bounty_hunter_suriken_toss.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  impact: dotaOnly('particles/units/heroes/hero_bounty_hunter/bounty_hunter_suriken_impact.vpcf'),
  toss: dotaSound('Hero_BountyHunter.Shuriken', 'Abrams.Melee.Swing'),
  tossHit: dotaSound('Hero_BountyHunter.Shuriken.Impact', 'Damage.Send.Crit'),
  trackCast: dotaFx('particles/units/heroes/hero_bounty_hunter/bounty_hunter_track_cast.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  tracked: dotaOnly('particles/units/heroes/hero_bounty_hunter/bounty_hunter_track_shield.vpcf'),
  track: dotaSound('Hero_BountyHunter.Target', 'Abrams.Melee.Swing'),
  smoke: dotaFx('particles/units/heroes/hero_bounty_hunter/bounty_hunter_windwalk.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  walk: dotaSound('Hero_BountyHunter.WindWalk', 'Abrams.Melee.Swing'),
  coins: dotaFx('particles/units/heroes/hero_bounty_hunter/bounty_hunter_jinada.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf'),
  jinada: dotaSound('Hero_BountyHunter.Jinada', 'Damage.Send.Crit'),
}

const bountyHunter: Kit = {
  spells: [
    {
      spell: 'shuriken_toss',
      anim: 'shuriken_toss_anim',
      seconds: 1,
      lands: 0.7,
      run(a) {
        a.later(0.25, () => {
          a.sound(a.me.entity, bhFx.toss)
          a.battle.bolt(bhFx.star, a.me.hand(), a.foe, 1000, () => {
            a.fx(bhFx.impact, a.foe.chest(), { seconds: 1 })
            a.sound(a.foe.entity, bhFx.tossHit)
            a.battle.hit(a.foe, a.me.pos, { stun: 0.35 })
          })
        })
      },
    },
    {
      spell: 'track',
      anim: 'cast_tracker_anim',
      seconds: 1,
      lands: 0.4,
      run(a) {
        a.later(0.3, () => {
          a.fx(bhFx.trackCast, a.me.hand(), { points: { 1: a.foe.chest() }, seconds: 1 })
          a.fx(bhFx.tracked, up(a.foe.pos, 120), { parent: a.foe.entity })
          a.sound(a.foe.entity, bhFx.track)
        })
      },
    },
  ],
  finisher: {
    spell: 'shadow_walk',
    anim: 'cast_shadow_walk_ally',
    seconds: 2,
    lands: 1.5,
    run(a) {
      // He fades into smoke, reappears at his foe's back and strikes.
      a.fx(bhFx.smoke, a.me.pos, { parent: a.me.entity, seconds: 2 })
      a.sound(a.me.entity, bhFx.walk)
      a.later(0.3, () => a.battle.fade(a.me, 40))
      a.later(1.1, () => {
        const behind = add(a.foe.pos, scale(toward(a.foe, a.me), -110))
        a.battle.teleport(a.me, behind, a.foe.pos)
      })
      a.later(1.3, () => {
        a.battle.fade(a.me, 255)
        a.me.puppet?.play('attack_jinada_anim', 0.6, a.battle.time)
      })
      a.later(1.5, () => {
        a.fx(bhFx.coins, a.foe.chest(), { points: { 1: a.me.chest() }, seconds: 1.5 })
        a.sound(a.foe.entity, bhFx.jinada)
        a.battle.hit(a.foe, a.me.pos, { stun: 1.5 })
      })
    },
  },
}

// ---------------------------------------------------------------- Broodmother
const bmoFx = {
  hunger: dotaFx('particles/units/heroes/hero_broodmother/broodmother_hunger_buff.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  hungerSound: dotaSound('Hero_Broodmother.InsatiableHunger', 'Abrams.Melee.Swing'),
  web: dotaFx('particles/units/heroes/hero_broodmother/broodmother_web.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  webThrow: dotaOnly('particles/units/heroes/hero_broodmother/broodmother_spin_web_cast.vpcf'),
  webSound: dotaSound('Hero_Broodmother.SpinWebCast', 'Abrams.Melee.Swing'),
  spit: dotaFx('particles/units/heroes/hero_broodmother/broodmother_web_cast.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  hatch: dotaOnly('particles/units/heroes/hero_broodmother/broodmother_spiderlings_spawn.vpcf'),
  spitSound: dotaSound('Hero_Broodmother.SpawnSpiderlingsCast', 'Abrams.Melee.Swing', 'ult'),
  spitHit: dotaSound('Hero_Broodmother.SpawnSpiderlingsImpact', 'Damage.Send.Crit'),
  hatchSound: dotaSound('Hero_Broodmother.SpawnSpiderlings', ''),
  spiderling: declare(dotaModels.spiderling.resource),
}

const broodmother: Kit = {
  spells: [
    {
      spell: 'spin_web',
      anim: 'broodmother_cast2_spin_web_anim',
      seconds: 1,
      lands: 0.4,
      run(a) {
        // A web spun over the ground between them.
        const at = add(a.me.pos, scale(sub(a.foe.pos, a.me.pos), 0.5))
        a.later(0.25, () => {
          a.fx(bmoFx.webThrow, a.me.hand(), { points: { 1: at }, seconds: 1 })
          a.fx(bmoFx.web, at, { points: { 1: x(450), 2: at, 3: at } })
          a.sound(a.me.entity, bmoFx.webSound)
        })
      },
    },
    {
      spell: 'insatiable_hunger',
      anim: 'broodmother_cast4_hunger_anim',
      seconds: 1.3,
      close: true,
      lands: 0.9,
      run(a) {
        a.fx(bmoFx.hunger, a.me.pos, { parent: a.me.entity, seconds: 4 })
        a.sound(a.me.entity, bmoFx.hungerSound)
        a.later(0.6, () => a.battle.attack(a.me, a.foe))
      },
    },
  ],
  finisher: {
    spell: 'spawn_spiderlings',
    anim: 'broodmother_cast1_spawn_spiderlings_anim',
    seconds: 2.2,
    lands: 0.8,
    run(a) {
      // She spits her young into her foe; they burst out of it.
      a.later(0.25, () => {
        a.sound(a.me.entity, bmoFx.spitSound)
        a.battle.bolt(bmoFx.spit, a.me.hand(), a.foe, 1200, () => {
          a.sound(a.foe.entity, bmoFx.spitHit)
          a.battle.hit(a.foe, a.me.pos)
        })
      })
      a.later(1.0, () => {
        const at = a.foe.pos
        a.fx(bmoFx.hatch, at, { seconds: 2 })
        a.soundAt(at, bmoFx.hatchSound)
        for (let i = 0; i < 4; i++) {
          const spot = add(at, { x: Math.cos(i * 1.57) * 80, y: Math.sin(i * 1.57) * 80, z: 0 })
          const s = a.battle.prop(bmoFx.spiderling, spot, Math.random() * 360, { seconds: 2 })
          const e = s?.entity()
          if (e !== undefined) playLoop(e, 'spiderling_attack')
        }
      })
    },
  },
}

// ---------------------------------------------------------------- Centaur
const cenFx = {
  stomp: dotaFx('particles/units/heroes/hero_centaur/centaur_warstomp.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
  stompSound: dotaSound('Hero_Centaur.HoofStomp', 'Abrams.Melee.Swing'),
  edge: dotaFx('particles/units/heroes/hero_centaur/centaur_double_edge.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
  edgeSound: dotaSound('Hero_Centaur.DoubleEdge', 'Damage.Send.Crit'),
  cast: dotaFx('particles/units/heroes/hero_centaur/centaur_stampede_cast.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  running: dotaOnly('particles/units/heroes/hero_centaur/centaur_stampede_haste.vpcf'),
  stampede: dotaSound('Hero_Centaur.Stampede.Cast', 'Abrams.Melee.Swing', 'ult'),
  trample: dotaSound('Hero_Centaur.Stampede.Stun', 'Damage.Send.Crit'),
}

const centaur: Kit = {
  spells: [
    {
      spell: 'hoof_stomp',
      anim: 'cast_hoofstomp',
      seconds: 1.3,
      close: true,
      lands: 0.5,
      run(a) {
        a.later(0.5, () => {
          a.fx(cenFx.stomp, a.me.pos, { points: { 1: radius(325) }, seconds: 2 })
          a.sound(a.me.entity, cenFx.stompSound)
          for (const e of a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, a.me.pos) < 340)) a.battle.hit(e, a.me.pos, { stun: 1.5 })
        })
      },
    },
    {
      spell: 'double_edge',
      anim: 'cast_doubledgec_anim',
      seconds: 1.1,
      close: true,
      lands: 0.4,
      run(a) {
        a.later(0.4, () => {
          a.fx(cenFx.edge, a.foe.pos, { points: { 1: a.foe.pos, 4: a.me.pos, 5: a.foe.pos }, seconds: 2 })
          a.sound(a.foe.entity, cenFx.edgeSound)
          a.battle.hit(a.foe, a.me.pos, { lift: { height: 40, seconds: 0.4 } })
          a.battle.hit(a.me, a.foe.pos)
        })
      },
    },
  ],
  finisher: {
    spell: 'stampede',
    anim: 'ulti',
    seconds: 2,
    lands: 1.0,
    run(a) {
      // He charges straight through his foe and tramples it.
      a.fx(cenFx.cast, a.me.pos, { seconds: 2 })
      a.fx(cenFx.running, a.me.pos, { parent: a.me.entity, seconds: 2 })
      a.sound(a.me.entity, cenFx.stampede)
      const past = add(a.foe.pos, scale(toward(a.me, a.foe), 260))
      a.later(0.4, () => a.battle.walk(a.me, past, 700))
      a.later(1.0, () => {
        a.sound(a.foe.entity, cenFx.trample)
        a.battle.hit(a.foe, a.me.pos, { lift: { height: 60, seconds: 0.5 } })
      })
    },
  },
}

// ---------------------------------------------------------------- Chaos Knight
const ckFx = {
  bolt: dotaFx('particles/units/heroes/hero_chaos_knight/chaos_knight_chaos_bolt.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  boltCast: dotaSound('Hero_ChaosKnight.ChaosBolt.Cast', 'Abrams.Melee.Swing'),
  boltHit: dotaSound('Hero_ChaosKnight.ChaosBolt.Impact', 'Damage.Send.Crit'),
  rift: dotaFx('particles/units/heroes/hero_chaos_knight/chaos_knight_reality_rift.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  torn: dotaOnly('particles/units/heroes/hero_chaos_knight/chaos_knight_reality_rift_buff.vpcf'),
  riftSound: dotaSound('Hero_ChaosKnight.RealityRift', 'Abrams.Melee.Swing'),
  split: dotaFx('particles/units/heroes/hero_chaos_knight/chaos_knight_phantasm.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  splitSound: dotaSound('Hero_ChaosKnight.Phantasm', 'Abrams.Melee.Swing', 'ult'),
  strike: dotaSound('Hero_ChaosKnight.ChaosStrike', 'Damage.Send.Crit'),
  copy: declare(dotaModels.chaos_knight.resource),
}

const chaosKnight: Kit = {
  spells: [
    {
      spell: 'chaos_bolt',
      anim: 'chaosbolt_anim',
      seconds: 1.1,
      lands: 0.9,
      run(a) {
        a.later(0.3, () => {
          a.sound(a.me.entity, ckFx.boltCast)
          a.battle.bolt(ckFx.bolt, a.me.hand(), a.foe, 700, () => {
            a.sound(a.foe.entity, ckFx.boltHit)
            a.battle.hit(a.foe, a.me.pos, { stun: 1 + Math.random() * 1.25 })
          })
        })
      },
    },
    {
      spell: 'reality_rift',
      anim: 'realityrift_anim',
      seconds: 1.2,
      lands: 0.5,
      run(a) {
        // Reality tears: both are pulled to a point between them.
        a.later(0.3, () => {
          a.fx(ckFx.rift, a.me.pos, { points: { 1: a.me.pos, 2: a.foe.pos }, seconds: 1.5 })
          a.sound(a.me.entity, ckFx.riftSound)
          const meet = add(a.foe.pos, scale(sub(a.me.pos, a.foe.pos), 0.5))
          a.battle.teleport(a.foe, meet, a.me.pos)
          a.battle.teleport(a.me, add(meet, scale(toward(a.foe, a.me), 110)), meet)
          a.fx(ckFx.torn, a.foe.pos, { parent: a.foe.entity, seconds: 3 })
        })
        a.later(0.6, () => a.battle.attack(a.me, a.foe))
      },
    },
  ],
  finisher: {
    spell: 'phantasm',
    anim: 'phantasm_anim',
    seconds: 2.2,
    lands: 1.6,
    run(a) {
      // Three phantasms split off and fall on his foe with him.
      a.fx(ckFx.split, a.me.pos, { parent: a.me.entity, seconds: 2 })
      a.sound(a.me.entity, ckFx.splitSound)
      a.later(0.5, () => {
        for (let i = 0; i < 3; i++) {
          const spot = add(a.foe.pos, scale(rotateFlat(toward(a.foe, a.me), 90 + i * 90), 120))
          const c = a.battle.prop(ckFx.copy, spot, yawOf(sub(a.foe.pos, spot)), { seconds: 1.7, color: 0x8080ff })
          const e = c?.entity()
          if (e !== undefined) playLoop(e, 'attack_anim')
        }
      })
      for (const t of [0.9, 1.25]) a.later(t, () => a.battle.hit(a.foe, a.me.pos))
      a.later(1.6, () => {
        a.sound(a.foe.entity, ckFx.strike)
        a.battle.hit(a.foe, a.me.pos, { lift: { height: 50, seconds: 0.5 } })
      })
    },
  },
}

// ---------------------------------------------------------------- Meepo
const meepoFx = {
  net: dotaFx('particles/units/heroes/hero_meepo/meepo_earthbind_projectile_fx.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  bound: dotaOnly('particles/units/heroes/hero_meepo/meepo_earthbind.vpcf'),
  netCast: dotaSound('Hero_Meepo.Earthbind.Cast', 'Abrams.Melee.Swing'),
  netHit: dotaSound('Hero_Meepo.Earthbind.Target', 'Damage.Send.Crit'),
  poofStart: dotaFx('particles/units/heroes/hero_meepo/meepo_poof_start.vpcf', 'particles/abilities/haze/haze_invis_smoke_bomb.vpcf'),
  poofEnd: dotaOnly('particles/units/heroes/hero_meepo/meepo_poof_end.vpcf'),
  poofChannel: dotaSound('Hero_Meepo.Poof.Channel', 'Drifter.Stalkers.Mark.Teleport.StartCast'),
  poofLand: dotaSound('Hero_Meepo.Poof.End00', 'Drifter.Stalkers.Mark.Teleport'),
  poofHit: dotaSound('Hero_Meepo.Poof.Damage', ''),
  ransack: dotaOnly('particles/units/heroes/hero_meepo/meepo_ransack.vpcf'),
  ransackSound: dotaSound('Hero_Meepo.Ransack', ''),
  copy: declare(dotaModels.meepo.resource),
}

const meepo: Kit = {
  spells: [
    {
      spell: 'earthbind',
      anim: 'earthbind_anim',
      seconds: 1.2,
      lands: 0.9,
      run(a) {
        // The net flies and pins the foe where it stands.
        a.later(0.3, () => {
          a.sound(a.me.entity, meepoFx.netCast)
          a.battle.bolt(meepoFx.net, a.me.hand(), a.foe, 857, () => {
            a.sound(a.foe.entity, meepoFx.netHit)
            a.fx(meepoFx.bound, a.foe.pos, { parent: a.foe.entity, seconds: 2 })
          }, { cp4: true })
        })
      },
    },
    {
      spell: 'poof',
      anim: 'poof_anim',
      seconds: 2.2,
      lands: 1.5,
      run(a) {
        // He digs in and channels, then pops up beside the foe in a burst.
        a.fx(meepoFx.poofStart, a.me.pos, { parent: a.me.entity, seconds: 1.5 })
        const stop = loopSound(a.me.entity, meepoFx.poofChannel)
        a.later(1.5, () => {
          stop()
          const spot = add(a.foe.pos, scale(toward(a.foe, a.me), 100))
          a.battle.teleport(a.me, spot, a.foe.pos)
          a.fx(meepoFx.poofEnd, spot, { seconds: 2 })
          a.sound(a.me.entity, meepoFx.poofLand)
          a.sound(a.foe.entity, meepoFx.poofHit)
          a.battle.hit(a.foe, a.me.pos)
        })
      },
    },
  ],
  finisher: {
    spell: 'divided_we_stand',
    anim: 'poof_end_anim',
    seconds: 2.2,
    lands: 1.6,
    run(a) {
      // Three more Meepos poof in around the foe, and all four dig in.
      a.later(0.3, () => {
        for (let i = 0; i < 3; i++) {
          const spot = add(a.foe.pos, scale(rotateFlat(toward(a.foe, a.me), 90 + i * 90), 110))
          a.fx(meepoFx.poofEnd, spot, { seconds: 2 })
          const c = a.battle.prop(meepoFx.copy, spot, yawOf(sub(a.foe.pos, spot)), { seconds: 1.9 })
          const e = c?.entity()
          if (e !== undefined) playLoop(e, 'attack_anim')
        }
        a.sound(a.me.entity, meepoFx.poofLand)
      })
      for (const t of [0.8, 1.1, 1.35]) {
        a.later(t, () => {
          a.fx(meepoFx.ransack, a.foe.pos, { parent: a.foe.entity, seconds: 1 })
          a.sound(a.foe.entity, meepoFx.ransackSound)
          a.battle.hit(a.foe, a.me.pos)
        })
      }
      a.later(1.6, () => a.battle.hit(a.foe, a.me.pos, { lift: { height: 50, seconds: 0.5 } }))
    },
  },
}

// ---------------------------------------------------------------- Chen
const chenFx = {
  bolt: dotaFx('particles/units/heroes/hero_chen/chen_penitence_proj.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  repent: dotaOnly('particles/units/heroes/hero_chen/chen_penitence_debuff.vpcf'),
  penCast: dotaSound('Hero_Chen.PenitenceCast', 'Abrams.Melee.Swing'),
  penHit: dotaSound('Hero_Chen.PenitenceImpact', 'Damage.Send.Crit'),
  favor: dotaFx('particles/units/heroes/hero_chen/chen_divine_favor.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf'),
  blessed: dotaOnly('particles/units/heroes/hero_chen/chen_divine_favor_buff.vpcf'),
  favorSound: dotaSound('Hero_Chen.DivineFavor.Cast', 'Abrams.Melee.Swing'),
  god: dotaFx('particles/units/heroes/hero_chen/chen_hand_of_god.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf'),
  godSound: dotaSound('Hero_Chen.HandOfGodHealHero', 'Abrams.Melee.Swing', 'ult'),
  attack: dotaFx('particles/units/heroes/hero_chen/chen_base_attack.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  attackHit: dotaSound('Hero_Chen.ProjectileImpact', ''),
}

const chen: Kit = {
  spells: [
    {
      spell: 'penitence',
      anim: 'cast1_penitence_anim',
      seconds: 1,
      lands: 0.8,
      run(a) {
        a.later(0.3, () => {
          a.sound(a.me.entity, chenFx.penCast)
          a.battle.bolt(chenFx.bolt, a.me.hand(), a.foe, 1400, () => {
            a.sound(a.foe.entity, chenFx.penHit)
            a.fx(chenFx.repent, a.foe.pos, { parent: a.foe.entity, seconds: 3 })
            a.battle.hit(a.foe, a.me.pos)
          })
        })
      },
    },
    {
      spell: 'divine_favor',
      anim: 'cast2_testoffaith_anim',
      seconds: 1,
      lands: 0.4,
      run(a) {
        a.later(0.3, () => {
          a.fx(chenFx.favor, a.me.pos, { parent: a.me.entity, seconds: 2 })
          a.fx(chenFx.blessed, a.me.pos, { parent: a.me.entity, seconds: 3 })
          a.sound(a.me.entity, chenFx.favorSound)
        })
      },
    },
  ],
  finisher: {
    spell: 'hand_of_god',
    anim: 'cast5_handofgod_anim',
    seconds: 2,
    lands: 1.6,
    run(a) {
      // Light falls on Chen and his side; then his god's bolts strike his foe.
      a.later(0.4, () => {
        for (const f of [a.me, ...a.battle.alliesOf(a.me)]) a.fx(chenFx.god, f.pos, { parent: f.entity, seconds: 2 })
        a.sound(a.me.entity, chenFx.godSound)
      })
      for (const [t, last] of [[1.0, false], [1.3, true]] as const) {
        a.later(t - 0.3, () =>
          a.battle.bolt(chenFx.attack, a.me.hand(), a.foe, 1100, () => {
            a.sound(a.foe.entity, chenFx.attackHit)
            a.battle.hit(a.foe, a.me.pos, last ? { lift: { height: 40, seconds: 0.4 } } : {})
          }, { cp4: true }),
        )
      }
    },
  },
}

// ---------------------------------------------------------------- Lina
const linaFx = {
  slave: dotaFx('particles/units/heroes/hero_lina/lina_spell_dragon_slave.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
  burn: dotaOnly('particles/units/heroes/hero_lina/lina_spell_dragon_slave_impact.vpcf'),
  slaveSound: dotaSound('Hero_Lina.DragonSlave', 'Inferno.Incend.Cast'),
  warn: dotaOnly('particles/units/heroes/hero_lina/lina_spell_light_strike_array_ray_team.vpcf'),
  array: dotaFx('particles/units/heroes/hero_lina/lina_spell_light_strike_array.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
  charge: dotaSound('Ability.PreLightStrikeArray', 'Inferno.FireBomb.Cast'),
  erupt: dotaSound('Ability.LightStrikeArray', 'Inferno.FireBomb.Explode'),
  laguna: dotaFx('particles/units/heroes/hero_lina/lina_spell_laguna_blade.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
  lagunaSound: dotaSound('Ability.LagunaBlade', 'Inferno.Incend.Cast', 'ult'),
  lagunaHit: dotaSound('Ability.LagunaBladeImpact', 'Inferno.Incend.Hit', 'ult'),
}

const lina: Kit = {
  spells: [
    {
      spell: 'dragon_slave',
      anim: 'cast1_dragon_slave',
      lands: 0.5,
      run(a) {
        a.later(0.25, () => {
          // The wave runs 1075 at 1200 a second; everyone on its line burns as it passes.
          const dir = toward(a.me, a.foe)
          const start = add(a.me.pos, scale(dir, 40))
          a.fx(linaFx.slave, start, { points: { 1: scale(dir, 1200) }, seconds: 1075 / 1200 })
          a.sound(a.me.entity, linaFx.slaveSound)
          for (const e of a.battle.enemiesOf(a.me)) {
            const along = (e.pos.x - start.x) * dir.x + (e.pos.y - start.y) * dir.y
            const off = Math.abs((e.pos.x - start.x) * dir.y - (e.pos.y - start.y) * dir.x)
            if (along < 0 || along > 1075 || off > 140) continue
            a.later(along / 1200, () => {
              a.fx(linaFx.burn, e.chest(), { parent: e.entity, seconds: 1.5 })
              a.battle.hit(e, a.me.pos)
            })
          }
        })
      },
    },
    {
      spell: 'light_strike_array',
      anim: 'light_strike_array_rhand_anim',
      lands: 0.8,
      run(a) {
        a.later(0.3, () => {
          // A circle on the foe; half a second later the column of fire, and everyone in it is stunned.
          const at = a.foe.pos
          a.fx(linaFx.warn, at, { points: { 1: { x: 250, y: 1, z: 1 } }, seconds: 0.8 })
          a.soundAt(at, linaFx.charge)
          a.later(0.5, () => {
            a.fx(linaFx.array, at, { points: { 1: { x: 250, y: 1, z: 1 } }, seconds: 3 })
            a.soundAt(at, linaFx.erupt)
            for (const e of a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, at) < 250)) {
              a.battle.hit(e, at, { lift: { height: 60, seconds: 0.4 }, stun: 2.4 })
            }
          })
        })
      },
    },
  ],
  finisher: {
    spell: 'laguna_blade',
    anim: 'laguna_blade_anim',
    seconds: 1.0,
    lands: 0.45,
    run(a) {
      a.later(0.2, () => {
        const hand = a.me.handEntity(0)
        a.fx(linaFx.laguna, a.me.hand(0), {
          ...(hand !== undefined ? { parent: hand } : {}),
          points: { 1: a.foe.chest() },
          seconds: 1.5,
        })
        a.sound(a.me.entity, linaFx.lagunaSound)
        a.later(0.25, () => {
          a.sound(a.foe.entity, linaFx.lagunaHit)
          a.battle.hit(a.foe, a.me.pos, { lift: { height: 50, seconds: 0.4 } })
        })
      })
    },
  },
}

// ---------------------------------------------------------------- Zeus
const zeusFx = {
  arc: dotaFx('particles/units/heroes/hero_zuus/zuus_arc_lightning.vpcf', 'particles/abilities/gigawatt/gigawatt_lightning_ball_zap.vpcf'),
  arcCast: dotaSound('Hero_Zuus.ArcLightning.Cast', 'Gigawatt.PowerSurge.Cast'),
  arcHit: dotaSound('Hero_Zuus.ArcLightning.Target', ''),
  field: dotaOnly('particles/units/heroes/hero_zuus/zuus_static_field.vpcf'),
  bolt: dotaFx('particles/units/heroes/hero_zuus/zuus_lightning_bolt.vpcf', 'particles/abilities/gigawatt/gigawatt_storm_cloud_ground_bolt_endcap.vpcf'),
  boltCast: dotaSound('Hero_Zuus.LightningBolt.Cast', 'Gigawatt.StormCloud.Bolt.Cast'),
  boltHit: dotaSound('Hero_Zuus.LightningBolt', 'Gigawatt.StormCloud.Bolt.Detonate'),
  wrath: dotaFx('particles/units/heroes/hero_zuus/zuus_thundergods_wrath.vpcf', 'particles/abilities/gigawatt/gigawatt_storm_cloud_ground_bolt_endcap.vpcf'),
  raise: dotaOnly('particles/units/heroes/hero_zuus/zuus_thundergods_wrath_start.vpcf'),
  precast: dotaSound('Hero_Zuus.GodsWrath.PreCast', 'Gigawatt.StormCloud.Bolt.Cast', 'ult'),
  wrathCast: dotaSound('Hero_Zuus.GodsWrath', '', 'ult'),
  wrathHit: dotaSound('Hero_Zuus.GodsWrath.Target', 'Gigawatt.StormCloud.Bolt.Detonate', 'ult'),
}

/** zeusSky draws a Zeus bolt from the sky onto a fighter (as heroes/zuus/spells/lightning_bolt.ts). */
const zeusSky = (a: Act, resource: string | undefined, f: Fighter): void => {
  a.fx(resource, up(f.pos, 50), { points: { 1: up(f.pos, 1500) }, seconds: 2 })
}

const zuus: Kit = {
  spells: [
    {
      spell: 'arc_lightning',
      anim: 'zuus_cast',
      lands: 0.3,
      run(a) {
        a.later(0.2, () => {
          a.sound(a.me.entity, zeusFx.arcCast)
          // From his hand to the foe, then on to each enemy near, a quarter second apart.
          const chain = [a.foe, ...a.battle.enemiesOf(a.me).filter((e) => e !== a.foe && distance(e.pos, a.foe.pos) < 450)]
          chain.forEach((e, i) => {
            a.later(i * 0.25, () => {
              const from = i === 0 ? a.me.hand(0) : chain[i - 1].chest()
              a.fx(zeusFx.arc, from, { ...(e.chestEntity !== undefined ? { follow: { 1: e.chestEntity } } : { points: { 1: e.chest() } }), seconds: 1 })
              a.fx(zeusFx.field, e.pos, { parent: e.entity, seconds: 1 })
              a.sound(e.entity, zeusFx.arcHit)
              a.battle.hit(e, a.me.pos)
            })
          })
        })
      },
    },
    {
      spell: 'lightning_bolt',
      anim: 'zuus_cast2',
      lands: 0.4,
      run(a) {
        a.sound(a.me.entity, zeusFx.boltCast)
        a.later(0.3, () => {
          zeusSky(a, zeusFx.bolt, a.foe)
          a.soundAt(a.foe.chest(), zeusFx.boltHit)
          a.fx(zeusFx.field, a.foe.pos, { parent: a.foe.entity, seconds: 1 })
          a.battle.hit(a.foe, a.me.pos, { stun: 0.35 })
        })
      },
    },
  ],
  finisher: {
    spell: 'thundergods_wrath',
    anim: 'zuus_cast4',
    seconds: 1.2,
    lands: 0.5,
    run(a) {
      // A bolt between his hands, then the sky falls on every enemy at once.
      const f = toward(a.me, a.foe)
      const side = { x: -f.y, y: f.x, z: 0 }
      const mid = add(up(a.me.pos, 80), scale(f, 20))
      a.fx(zeusFx.raise, a.me.pos, { points: { 1: add(mid, scale(side, 30)), 2: add(mid, scale(side, -30)) }, seconds: 1.5 })
      a.sound(a.me.entity, zeusFx.precast)
      a.later(0.4, () => {
        a.sound(a.me.entity, zeusFx.wrathCast)
        for (const e of a.battle.enemiesOf(a.me)) {
          zeusSky(a, zeusFx.wrath, e)
          a.soundAt(e.chest(), zeusFx.wrathHit)
          a.battle.hit(e, a.me.pos, { lift: { height: 40, seconds: 0.35 } })
        }
      })
    },
  },
}

// ---------------------------------------------------------------- Tidehunter
const tideFx = {
  gush: dotaFx('particles/units/heroes/hero_tidehunter/tidehunter_gush.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  splash: dotaOnly('particles/units/heroes/hero_tidehunter/tidehunter_gush_splash.vpcf'),
  drip: dotaOnly('particles/units/heroes/hero_tidehunter/tidehunter_gush_slow.vpcf'),
  gushCast: dotaSound('Ability.GushCast', 'Abrams.Melee.Swing'),
  gushHit: dotaSound('Ability.GushImpact', 'Damage.Receive.Poison'),
  smash: dotaFx('particles/units/heroes/hero_tidehunter/tidehunter_anchor_hero.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
  smashSound: dotaSound('Hero_Tidehunter.AnchorSmash', 'Abrams.Melee.Swing'),
  ravage: dotaFx('particles/units/heroes/hero_tidehunter/tidehunter_spell_ravage.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
  ravaged: dotaOnly('particles/units/heroes/hero_tidehunter/tidehunter_spell_ravage_hit.vpcf'),
  ravageSound: dotaSound('Ability.Ravage', 'Damage.Send.Crit', 'ult'),
  ravageHit: dotaSound('Hero_Tidehunter.RavageDamage', 'Damage.Send.Crit'),
}

const tidehunter: Kit = {
  spells: [
    {
      spell: 'gush',
      anim: 'gush_anim',
      lands: 0.6,
      run(a) {
        a.later(0.3, () => {
          a.sound(a.me.entity, tideFx.gushCast)
          a.battle.bolt(tideFx.gush, a.me.hand(0), a.foe, 2500, () => {
            a.fx(tideFx.splash, a.foe.pos, { points: { 3: a.foe.pos }, seconds: 2 })
            a.fx(tideFx.drip, a.foe.pos, { parent: a.foe.entity, ...(a.foe.entity !== undefined ? { follow: { 3: a.foe.entity } } : {}), seconds: 3 })
            a.sound(a.foe.entity, tideFx.gushHit)
            a.battle.hit(a.foe, a.me.pos)
          })
        })
      },
    },
    {
      spell: 'anchor_smash',
      anim: 'anchor_smash_anim',
      close: true,
      lands: 0.4,
      run(a) {
        a.later(0.4, () => {
          a.fx(tideFx.smash, a.me.pos, { parent: a.me.entity, points: { 2: radius(375) }, seconds: 2 })
          a.sound(a.me.entity, tideFx.smashSound)
          for (const e of a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, a.me.pos) < 375)) a.battle.hit(e, a.me.pos)
        })
      },
    },
  ],
  finisher: {
    spell: 'ravage',
    anim: 'ravage_anim',
    seconds: 1.6,
    lands: 0.9,
    run(a) {
      a.later(0.3, () => {
        // Five rings of tentacles race out to 1250 at 725 a second; each enemy is flung up as the ring reaches it.
        const center = a.me.pos
        const rings: Record<number, Vector> = {}
        for (let i = 1; i <= 5; i++) rings[i] = { x: (1250 * i) / 5, y: 1, z: 0 }
        a.fx(tideFx.ravage, center, { points: rings, seconds: 1250 / 725 + 2.5 })
        a.soundAt(center, tideFx.ravageSound)
        for (const e of a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, center) < 1250)) {
          a.later(distance(e.pos, center) / 725, () => {
            a.fx(tideFx.ravaged, e.pos, { parent: e.entity, seconds: 2 })
            a.sound(e.entity, tideFx.ravageHit)
            a.battle.hit(e, center, { lift: { height: 220, seconds: 0.8 }, stun: 2.4 })
          })
        }
      })
    },
  },
}

// ---------------------------------------------------------------- Dark Seer
const dsFx = {
  vacuum: dotaFx('particles/units/heroes/hero_dark_seer/dark_seer_vacuum.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
  vacuumSound: dotaSound('Hero_Dark_Seer.Vacuum', 'Damage.Send.Crit'),
  shell: dotaFx('particles/units/heroes/hero_dark_seer/dark_seer_ion_shell.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  zap: dotaOnly('particles/units/heroes/hero_dark_seer/dark_seer_ion_shell_damage.vpcf'),
  shellSound: dotaSound('Hero_Dark_Seer.Ion_Shield_Start', 'Abrams.Melee.Swing'),
  wall: dotaFx('particles/units/heroes/hero_dark_seer/dark_seer_wall_of_replica.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  replicate: dotaOnly('particles/units/heroes/hero_dark_seer/dark_seer_wall_of_replica_replicate.vpcf'),
  wallSound: dotaSound('Hero_Dark_Seer.Wall_of_Replica_Start', 'Damage.Send.Crit', 'ult'),
}

const darkSeer: Kit = {
  spells: [
    {
      spell: 'vacuum',
      anim: 'vacuum_anim',
      lands: 1.0,
      run(a) {
        // A vacuum opens just past his foe and sucks it in.
        a.later(0.4, () => {
          const center = add(a.foe.pos, scale(toward(a.me, a.foe), 160))
          a.fx(dsFx.vacuum, center, { points: { 1: radius(550) }, seconds: 2 })
          a.soundAt(center, dsFx.vacuumSound)
          a.battle.hit(a.foe, center, { stun: 0.6, lift: { height: 40, seconds: 0.6, land: center } })
        })
      },
    },
    {
      spell: 'ion_shell',
      anim: 'ion_shell_anim',
      close: true,
      lands: 0.8,
      run(a) {
        // He shells himself; the shell zaps his foe as they fight.
        a.later(0.2, () => {
          a.fx(dsFx.shell, a.me.pos, { parent: a.me.entity, points: { 1: radius(50) }, seconds: 3 })
          a.sound(a.me.entity, dsFx.shellSound)
        })
        for (const t of [0.8, 1.6, 2.4]) {
          a.later(t, () => {
            a.fx(dsFx.zap, a.me.pos, { parent: a.me.entity, ...(a.foe.entity !== undefined ? { follow: { 1: a.foe.entity } } : {}), seconds: 0.6 })
            a.battle.hit(a.foe, a.me.pos)
          })
        }
      },
    },
  ],
  finisher: {
    spell: 'wall_of_replica',
    anim: 'wall_anim',
    seconds: 2.2,
    lands: 1.6,
    run(a) {
      // A wall of light rises between them; the foe's own replica steps out of it and strikes it down.
      a.later(0.2, () => {
        const mid = add(a.me.pos, scale(sub(a.foe.pos, a.me.pos), 0.5))
        const along = rotateFlat(toward(a.me, a.foe), 90)
        a.fx(dsFx.wall, add(mid, scale(along, -650)), { points: { 1: add(mid, scale(along, 650)) }, seconds: 2 })
        a.sound(a.me.entity, dsFx.wallSound)
        a.battle.hit(a.foe, mid)
      })
      a.later(0.7, () => {
        a.fx(dsFx.replicate, a.foe.pos, { parent: a.foe.entity, seconds: 2 })
        const spot = add(a.foe.pos, scale(toward(a.foe, a.me), 120))
        const m = dotaModels[a.foe.spec.model] as { resource: string; attack?: string }
        const c = a.battle.prop(declare(m.resource), spot, yawOf(sub(a.foe.pos, spot)), { seconds: 1.4, color: 0xc8a0ff })
        const e = c?.entity()
        if (e !== undefined && m.attack) playLoop(e, m.attack)
      })
      for (const t of [1.0, 1.3]) a.later(t, () => a.battle.hit(a.foe, a.me.pos))
      a.later(1.6, () => a.battle.hit(a.foe, a.me.pos, { lift: { height: 50, seconds: 0.5 } }))
    },
  },
}

// ---------------------------------------------------------------- Clockwerk
const cwFx = {
  battery: dotaFx('particles/units/heroes/hero_rattletrap/rattletrap_battery_assault.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf'),
  shrapnel: dotaOnly('particles/units/heroes/hero_rattletrap/rattletrap_battery_shrapnel.vpcf'),
  batteryLaunch: dotaSound('Hero_Rattletrap.Battery_Assault_Launch', 'Damage.Send.Crit'),
  batteryHit: dotaSound('Hero_Rattletrap.Battery_Assault_Impact', 'Damage.Receive.Poison'),
  flare: dotaFx('particles/units/heroes/hero_rattletrap/rattletrap_rocket_flare.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  flareBurst: dotaOnly('particles/units/heroes/hero_rattletrap/rattletrap_rocket_flare_explosion.vpcf'),
  flareFire: dotaSound('Hero_Rattletrap.Rocket_Flare.Fire', 'Damage.Send.Crit'),
  flareExplode: dotaSound('Hero_Rattletrap.Rocket_Flare.Explode', 'Damage.Send.Crit'),
  hook: dotaFx('particles/units/heroes/hero_rattletrap/rattletrap_hookshot.vpcf', 'particles/abilities/kelvin/ice_beam_dmg.vpcf'),
  hookFire: dotaSound('Hero_Rattletrap.Hookshot.Fire', 'Bebop.Hook.Cast'),
  hookImpact: dotaSound('Hero_Rattletrap.Hookshot.Impact', 'Bebop.Hook.NPC'),
  hookDamage: dotaSound('Hero_Rattletrap.Hookshot.Damage', 'Damage.Send.Crit', 'ult'),
}

const rattletrap: Kit = {
  spells: [
    {
      spell: 'battery_assault',
      anim: 'battery_assault',
      close: true,
      seconds: 1.6,
      lands: 0.3,
      run(a) {
        // His battery crackles; shrapnel bursts into whoever is near, again and again.
        a.fx(cwFx.battery, a.me.pos, { parent: a.me.entity, points: { 1: a.me.chest(), 2: x(600) }, seconds: 2.4 })
        for (const t of [0.2, 0.9, 1.6]) {
          a.later(t, () => {
            const near = a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, a.me.pos) < 275)
            const e = near[Math.floor(Math.random() * near.length)] ?? a.foe
            a.fx(cwFx.shrapnel, a.me.chest(), { ...(e.chestEntity !== undefined ? { follow: { 1: e.chestEntity } } : { points: { 1: e.chest() } }), seconds: 1 })
            a.sound(a.me.entity, cwFx.batteryLaunch)
            a.sound(e.entity, cwFx.batteryHit)
            a.battle.hit(e, a.me.pos, { stun: 0.1 })
          })
        }
      },
    },
    {
      spell: 'rocket_flare',
      anim: 'rocketFlare_anim',
      lands: 0.9,
      run(a) {
        // A rocket off his back, arcing onto the foe.
        a.later(0.3, () => {
          const at = a.foe.pos
          const flight = Math.max(0.3, distance(a.me.pos, at) / 2250)
          const rocket = a.fx(cwFx.flare, up(a.me.pos, 90), { points: { 1: at, 2: x(2250) } })
          a.sound(a.me.entity, cwFx.flareFire)
          a.later(flight, () => {
            rocket?.remove()
            a.fx(cwFx.flareBurst, at, { points: { 3: at }, seconds: 2 })
            a.soundAt(at, cwFx.flareExplode)
            for (const e of a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, at) < 600)) a.battle.hit(e, at, { stun: 0.4 })
          })
        })
      },
    },
  ],
  finisher: {
    spell: 'hookshot',
    anim: 'hookshot_start_anim',
    seconds: 1.4,
    lands: 0.6,
    run(a) {
      // The hook flies, bites, and reels him in: he crashes into the foe.
      a.later(0.3, () => {
        const head = a.foe.chestEntity
        const chain = a.fx(cwFx.hook, a.me.chest(), { parent: a.me.entity, ...(head !== undefined ? { follow: { 1: head } } : {}), points: head === undefined ? { 1: a.foe.chest(), 2: x(6000), 3: x(2) } : { 2: x(6000), 3: x(2) } })
        a.sound(a.me.entity, cwFx.hookFire)
        a.later(0.1, () => a.sound(a.foe.entity, cwFx.hookImpact))
        a.later(0.15, () => {
          a.me.puppet?.play('hookshot_loop_anim', 0.4, a.battle.time)
          a.battle.walk(a.me, add(a.foe.pos, scale(toward(a.foe, a.me), 90)), 2400)
        })
        a.later(0.35, () => {
          chain?.remove()
          a.sound(a.foe.entity, cwFx.hookDamage)
          for (const e of a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, a.foe.pos) < 175)) a.battle.hit(e, a.me.pos, { stun: 1.6, lift: { height: 60, seconds: 0.4 } })
        })
      })
    },
  },
}

// ---------------------------------------------------------------- Clinkz
const clinkzFx = {
  strafe: dotaFx('particles/units/heroes/hero_clinkz/clinkz_strafe.vpcf', 'particles/abilities/pocket/pocket_damage_buff.vpcf'),
  strafeSound: dotaSound('Hero_Clinkz.Strafe', 'Hornet.Assassinate.Zoom.In'),
  arrow: dotaFx('particles/units/heroes/hero_clinkz/clinkz_searing_arrow.vpcf', 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'),
  searing: dotaSound('Hero_Clinkz.SearingArrows', ''),
  searingHit: dotaSound('Hero_Clinkz.SearingArrows.Impact', 'Damage.Send.Crit'),
  smoke: dotaFx('particles/units/heroes/hero_clinkz/clinkz_windwalk.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  walk: dotaSound('Hero_Clinkz.WindWalk', 'Abrams.Melee.Swing'),
  rise: dotaOnly('particles/units/heroes/hero_clinkz/clinkz_burning_army_start.vpcf'),
  archer: dotaSound('Hero_Clinkz.Skeleton_Archer.Spawn', ''),
}

const clinkz: Kit = {
  spells: [
    {
      spell: 'strafe',
      anim: attackAnim('clinkz') ?? 'attack_anim',
      seconds: 1.6,
      lands: 0.3,
      run(a) {
        // His bow blurs: a stream of arrows.
        a.fx(clinkzFx.strafe, a.me.pos, { parent: a.me.entity, seconds: 1.6 })
        a.sound(a.me.entity, clinkzFx.strafeSound)
        for (const [i, t] of [0.1, 0.35, 0.6, 0.85, 1.1].entries()) {
          a.later(t, () => {
            a.me.puppet?.play(attackAnim('clinkz') ?? 'attack_anim', 0.3, a.battle.time)
            a.battle.bolt(clinkzFx.arrow, a.me.hand(), a.foe, 1900, () => {
              a.sound(a.foe.entity, clinkzFx.searingHit)
              a.battle.hit(a.foe, a.me.pos, i === 4 ? { lift: { height: 30, seconds: 0.3 } } : {})
            }, { cp4: true })
          })
        }
      },
    },
    {
      spell: 'searing_arrows',
      anim: attackAnim('clinkz') ?? 'attack_anim',
      lands: 0.5,
      run(a) {
        a.later(0.2, () => {
          a.sound(a.me.entity, clinkzFx.searing)
          a.battle.bolt(clinkzFx.arrow, a.me.hand(), a.foe, 1900, () => {
            a.sound(a.foe.entity, clinkzFx.searingHit)
            a.battle.hit(a.foe, a.me.pos)
          }, { cp4: true })
        })
      },
    },
  ],
  finisher: {
    spell: 'skeleton_walk',
    anim: 'windwalk_anim',
    seconds: 1.8,
    lands: 1.4,
    run(a) {
      // He fades into smoke, walks unseen to his foe's side, and the archers rise with him.
      a.fx(clinkzFx.smoke, a.me.pos, { parent: a.me.entity, points: { 1: a.me.pos }, seconds: 2 })
      a.sound(a.me.entity, clinkzFx.walk)
      a.battle.fade(a.me, 60)
      const side = rotateFlat(toward(a.foe, a.me), 70)
      a.later(0.2, () => a.battle.walk(a.me, add(a.foe.pos, scale(side, 260)), 520))
      a.later(1.1, () => {
        a.battle.fade(a.me, 255)
        for (const k of [-1, 1]) a.fx(clinkzFx.rise, add(a.me.pos, scale(rotateFlat(side, 90 * k), 120)), { seconds: 2 })
        a.sound(a.me.entity, clinkzFx.archer)
      })
      for (const t of [1.2, 1.3, 1.4]) {
        a.later(t, () =>
          a.battle.bolt(clinkzFx.arrow, a.me.hand(), a.foe, 1900, () => {
            a.sound(a.foe.entity, clinkzFx.searingHit)
            a.battle.hit(a.foe, a.me.pos, t === 1.4 ? { lift: { height: 50, seconds: 0.4 } } : {})
          }, { cp4: true }),
        )
      }
    },
  },
}

// ---------------------------------------------------------------- Dark Willow
const dwFx = {
  bramble: dotaFx('particles/units/heroes/hero_dark_willow/dark_willow_bramble.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  rooted: dotaOnly('particles/units/heroes/hero_dark_willow/dark_willow_bramble_root.vpcf'),
  brambleCast: dotaSound('Hero_DarkWillow.Brambles.Cast', 'Inferno.FireBomb.Cast'),
  brambleHit: dotaSound('Hero_DarkWillow.Bramble.Target', 'Damage.Receive.Poison'),
  curse: dotaFx('particles/units/heroes/hero_dark_willow/dark_willow_ley_cast.vpcf', 'particles/abilities/gigawatt/gigawatt_lightning_ball_zap.vpcf'),
  crown: dotaOnly('particles/units/heroes/hero_dark_willow/dark_willow_leyconduit_start.vpcf'),
  crownBurst: dotaOnly('particles/units/heroes/hero_dark_willow/dark_willow_leyconduit_marker.vpcf'),
  crownCast: dotaSound('Hero_DarkWillow.Ley.Cast', 'Abrams.Melee.Swing'),
  crownStun: dotaSound('Hero_DarkWillow.Ley.Stun', 'Damage.Send.Crit'),
  wisp: dotaFx('particles/units/heroes/hero_dark_willow/dark_willow_willowisp_ambient.vpcf', 'particles/abilities/gigawatt/gigawatt_lightning_ball_zap.vpcf'),
  wispBolt: dotaOnly('particles/units/heroes/hero_dark_willow/dark_willow_willowisp_base_attack.vpcf'),
  wispPop: dotaOnly('particles/units/heroes/hero_dark_willow/dark_willow_willowisp_base_attack_explode.vpcf'),
  wispCast: dotaSound('Hero_DarkWillow.WispStrike.Cast', 'Gigawatt.PowerSurge.Cast', 'ult'),
  wispHit: dotaSound('Hero_DarkWillow.WillOWisp.Damage', 'Damage.Send.Crit'),
}

const darkWillow: Kit = {
  spells: [
    {
      spell: 'bramble_maze',
      anim: 'cast1_bramble',
      lands: 0.8,
      run(a) {
        // Brambles burst up round her foe and one latches on.
        a.later(0.3, () => {
          a.sound(a.me.entity, dwFx.brambleCast)
          for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * 360
            a.fx(dwFx.bramble, add(a.foe.pos, scale(rotateFlat(toward(a.foe, a.me), ang), i % 2 ? 220 : 120)), { seconds: 3 })
          }
          a.later(0.3, () => {
            a.fx(dwFx.rooted, a.foe.pos, { parent: a.foe.entity, points: { 3: a.foe.pos }, seconds: 2.5 })
            a.sound(a.foe.entity, dwFx.brambleHit)
            a.battle.hit(a.foe, a.foe.pos, { stun: 2.0 })
          })
        })
      },
    },
    {
      spell: 'cursed_crown',
      anim: 'cast3_cursed_crown',
      lands: 1.6,
      run(a) {
        // A crown of fae light on the foe; it bursts and everyone near it reels.
        a.later(0.2, () => {
          a.fx(dwFx.curse, a.me.hand(), { points: { 1: a.foe.chest() }, seconds: 1.2 })
          a.sound(a.me.entity, dwFx.crownCast)
          a.fx(dwFx.crown, a.foe.pos, { parent: a.foe.entity, ...(a.foe.entity !== undefined ? { follow: { 3: a.foe.entity, 4: a.foe.entity } } : {}), seconds: 1.4 })
        })
        a.later(1.6, () => {
          const at = a.foe.pos
          a.fx(dwFx.crownBurst, at, { points: { 2: x(360) }, seconds: 2 })
          a.soundAt(at, dwFx.crownStun)
          for (const e of a.battle.enemiesOf(a.me).filter((e) => distance(e.pos, at) < 360)) a.battle.hit(e, at, { stun: 2.4 })
        })
      },
    },
  ],
  finisher: {
    spell: 'bedlam',
    anim: 'cast4_wisp_self',
    seconds: 2.2,
    lands: 1.9,
    run(a) {
      // Jex whirls round her and pelts the foe with bolt after bolt.
      const jex = a.battle.point(up(a.me.pos, 60))
      if (jex) a.fx(dwFx.wisp, up(a.me.pos, 60), { parent: jex.entity(), seconds: 2.4 })
      a.sound(a.me.entity, dwFx.wispCast)
      let ang = 0
      let jexAt = up(a.me.pos, 60)
      a.battle.move((_now, dt) => {
        ang += dt * Math.PI * 2 * 0.6
        jexAt = up(add(a.me.pos, { x: Math.cos(ang) * 160, y: Math.sin(ang) * 160, z: 0 }), 60)
        jex?.move(jexAt)
        return a.me.alive
      })
      for (let i = 0; i < 7; i++) {
        a.later(0.3 + i * 0.25, () => {
          const from = jexAt
          const c = a.foe.chestEntity
          const bolt = a.fx(dwFx.wispBolt, from, { ...(c !== undefined ? { follow: { 1: c } } : {}), points: c === undefined ? { 1: a.foe.chest(), 2: x(1400) } : { 2: x(1400) } })
          a.later(0.2, () => {
            bolt?.remove()
            a.fx(dwFx.wispPop, a.foe.chest(), { points: { 3: a.foe.chest() }, seconds: 1 })
            a.sound(a.foe.entity, dwFx.wispHit)
            a.battle.hit(a.foe, a.me.pos, i === 6 ? { lift: { height: 50, seconds: 0.4 } } : {})
          })
        })
      }
    },
  },
}

/** kits are the heroes' battle moves, by hero id. */
export const kits: Readonly<Record<string, Kit>> = {
  invoker,
  juggernaut,
  crystal_maiden: crystalMaiden,
  earth_spirit: earthSpirit,
  furion,
  puck,
  brewmaster,
  pudge,
  tiny,
  sniper,
  ancient_apparition: ancientApparition,
  necrolyte,
  legion_commander: legionCommander,
  bristleback,
  lion,
  axe,
  witchdoctor,
  marci,
  arc_warden: arcWarden,
  abaddon,
  alchemist,
  antimage,
  bane,
  batrider,
  beastmaster,
  blood_seeker: bloodSeeker,
  bounty_hunter: bountyHunter,
  broodmother,
  centaur,
  chaos_knight: chaosKnight,
  chen,
  meepo,
  lina,
  zuus,
  tidehunter,
  dark_seer: darkSeer,
  rattletrap,
  clinkz,
  dark_willow: darkWillow,
}
