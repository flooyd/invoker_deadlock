// Invoker's effects. Dota's own come first (DOTA, compiled into the mount by
// scripts/particles.mjs): each is undefined if it didn't compile, and the
// spell then draws its Deadlock stand-in from FX instead. The FX paths come
// from Deadlock's scripts/abilities.vdata fields such as m_ExplodeParticle, so
// each is a whole effect, not a sub-part. Every path is declared for precache.
//
// The sounds are Dota's too (scripts/dotasounds.mjs), each with a Deadlock
// event to fall back on, or '' for none.
//
// How Dota's ability code sets each particle's control points is noted beside
// it; NOTES.md, "Invoker's Dota effects", has what was learned.
import { dotaOnly } from '../../core/dotafx'
import { dotaSound } from '../../core/dotasound'
import { declare } from '../../core/effects'

export const DOTA = {
  // Sun Strike. Both: CP0 the point, CP1.x the radius. _team is the warning.
  sunWarn: dotaOnly('particles/units/heroes/hero_invoker/invoker_sun_strike_team.vpcf'),
  sunStrike: dotaOnly('particles/units/heroes/hero_invoker/invoker_sun_strike.vpcf'),
  // Cold Snap: CP0 the target, CP1 where the hit came from. Plays on every freeze.
  coldSnap: dotaOnly('particles/units/heroes/hero_invoker/invoker_cold_snap.vpcf'),
  // Ghost Walk: a burst at his feet; the debuff rides slowed enemies.
  ghostWalk: dotaOnly('particles/units/heroes/hero_invoker/invoker_ghost_walk.vpcf'),
  ghostDebuff: dotaOnly('particles/units/heroes/hero_invoker/invoker_ghost_walk_debuff.vpcf'),
  // Tornado flies itself: CP0 the start, CP1 its velocity. _child rides a lifted unit.
  tornado: dotaOnly('particles/units/heroes/hero_invoker/invoker_tornado.vpcf'),
  tornadoChild: dotaOnly('particles/units/heroes/hero_invoker/invoker_tornado_child.vpcf'),
  // EMP: CP0 the point, CP1.x the radius. Removing it plays the burst (its end cap).
  emp: dotaOnly('particles/units/heroes/hero_invoker/invoker_emp.vpcf'),
  // Alacrity: on the hero; _buff is the icon over his head.
  alacrity: dotaOnly('particles/units/heroes/hero_invoker/invoker_alacrity.vpcf'),
  alacrityBuff: dotaOnly('particles/units/heroes/hero_invoker/invoker_alacrity_buff.vpcf'),
  // Chaos Meteor. _fly: CP0 the sky, CP1 the landing point, CP2.x the seconds.
  // The meteor itself rolls by its own velocity (CP1) from CP0, with Dota's
  // meteor model, the landing blast and the fire trail; removing it crumbles it.
  meteorFly: dotaOnly('particles/units/heroes/hero_invoker/invoker_chaos_meteor_fly.vpcf'),
  meteor: dotaOnly('particles/units/heroes/hero_invoker/invoker_chaos_meteor.vpcf'),
  meteorBurn: dotaOnly('particles/units/heroes/hero_invoker/invoker_chaos_meteor_burn_debuff.vpcf'),
  // Deafening Blast flies itself too: CP0 the start, CP1 its velocity.
  blast: dotaOnly('particles/units/heroes/hero_invoker/invoker_deafening_blast.vpcf'),
  blastKnock: dotaOnly('particles/units/heroes/hero_invoker/invoker_deafening_blast_knockback_debuff.vpcf'),
  blastDisarm: dotaOnly('particles/units/heroes/hero_invoker/invoker_deafening_blast_disarm_debuff.vpcf'),
  // Ice Wall: both run from CP0 to CP1, the wall's ends. _b is the spikes.
  iceWall: dotaOnly('particles/units/heroes/hero_invoker/invoker_ice_wall.vpcf'),
  iceWallSpikes: dotaOnly('particles/units/heroes/hero_invoker/invoker_ice_wall_b.vpcf'),
  iceWallDebuff: dotaOnly('particles/units/heroes/hero_invoker/invoker_ice_wall_debuff.vpcf'),
  // Forge Spirit: the fire that rides each spirit (mobs/kinds.ts plays it as the kind's bodyFx).
  forgeAmbient: dotaOnly('particles/units/heroes/hero_invoker/invoker_forge_spirit_ambient.vpcf'),
  // Invoke: on the hero.
  invoke: dotaOnly('particles/units/heroes/hero_invoker/invoker_invoke.vpcf'),
  // The orbs: each flies from CP0 to CP1 (its attach_orbN point) and stays there.
  quasOrb: dotaOnly('particles/units/heroes/hero_invoker/invoker_quas_orb.vpcf'),
  wexOrb: dotaOnly('particles/units/heroes/hero_invoker/invoker_wex_orb.vpcf'),
  exortOrb: dotaOnly('particles/units/heroes/hero_invoker/invoker_exort_orb.vpcf'),
  // The attack: steers itself to CP1 (core/projectile.ts, steer).
  attack: dotaOnly('particles/units/heroes/hero_invoker/invoker_base_attack.vpcf'),
} as const

export const FX = {
  // Sun Strike: a telegraph ring, then Seven's storm-cloud bolt and a blast.
  sunWarn: declare('particles/abilities/pocket/pocket_satchel_ring_telegraph.vpcf'),
  sunBolt: declare('particles/abilities/gigawatt/gigawatt_storm_cloud_ground_bolt_endcap.vpcf'),
  sunBlast: declare('particles/abilities/heavy_barrage_explode.vpcf'),
  // Cold Snap: Kelvin's frost.
  coldCast: declare('particles/abilities/kelvin/kelvin_ice_grenade_explode_v2.vpcf'),
  coldDebuff: declare('particles/abilities/kelvin/kelvin_ice_grenade_slow.vpcf'),
  coldProc: declare('particles/abilities/kelvin/ice_beam_dmg.vpcf'),
  // Ghost Walk: Haze's smoke.
  ghostCast: declare('particles/abilities/haze/haze_invis_smoke_bomb.vpcf'),
  slowDebuff: declare('particles/generic/generic_slow_debuff.vpcf'),
  // Tornado: Kali's whirling blade.
  tornado: declare('particles/abilities/kali/kali_tornado_blade.vpcf'),
  // EMP: Architect's charging aura, then Pocket's satchel blast.
  empCharge: declare('particles/abilities/architect/architect_emp_aura_aoe.vpcf'),
  empBlast: declare('particles/abilities/pocket/pocket_satchel_detonation.vpcf'),
  // Alacrity: Pocket's damage buff.
  alacrity: declare('particles/abilities/pocket/pocket_damage_buff.vpcf'),
  // Chaos Meteor: a glowing, tinted boulder wrapped in Infernus's napalm
  // flames, leaving his incendiary ground fire where it rolls.
  meteorRock: declare('models/rocks/boulder_03/boulder_03.vmdl'),
  meteorFlames: declare('particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
  meteorGroundFire: declare('particles/abilities/inferno/inferno_incendiary_ground_fire.vpcf'),
  meteorImpact: declare('particles/abilities/inferno/inferno_napalm_explode.vpcf'),
  meteorImpactBig: declare('particles/abilities/engineer/engineer_barrage_explode.vpcf'),
  // Forge Spirit: an afterburn pop where they appear.
  forgeSpawn: declare('particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
  // Deafening Blast: Priest's cone.
  blastCone: declare('particles/abilities/priest/priest_cone_aoe.vpcf'),
  blastHit: declare('particles/abilities/priest/priest_cone_impact.vpcf'),
  // Invoke.
  invoke: declare('particles/upgrades/magic_purge.vpcf'),
  // Ice Wall uses Invoker's own ice spike model.
  iceSpike: declare('models/heroes/invoker/invoker_ice_spike.vmdl'),
} as const

export const SOUND = {
  sunCast: dotaSound('Hero_Invoker.SunStrike.Charge', 'Gigawatt.StormCloud.Bolt.Cast', 'ult'),
  sunBlast: dotaSound('Hero_Invoker.SunStrike.Ignite', 'Gigawatt.StormCloud.Bolt.Detonate', 'ult'),
  coldCast: dotaSound('Hero_Invoker.ColdSnap.Cast', ''),
  coldSnap: dotaSound('Hero_Invoker.ColdSnap', 'Kelvin.IceGrenade.Explode'),
  coldProc: dotaSound('Hero_Invoker.ColdSnap.Freeze', 'Kelvin.IceGrenade.Hit'),
  ghost: dotaSound('Hero_Invoker.GhostWalk', 'Haze.Smoke.Bomb.Cast'),
  tornadoCast: dotaSound('Hero_Invoker.Tornado.Cast', 'Mirage.A1.Tornado.Cast'),
  tornadoLoop: dotaSound('Hero_Invoker.Tornado', ''),
  tornadoTarget: dotaSound('Hero_Invoker.Tornado.Target', ''),
  tornadoLand: dotaSound('Hero_Invoker.Tornado.LandDamage', ''),
  empCast: dotaSound('Hero_Invoker.EMP.Cast', ''),
  empCharge: dotaSound('Hero_Invoker.EMP.Charge', 'Pocket.Satchel.Cast'),
  empBlast: dotaSound('Hero_Invoker.EMP.Discharge', 'Pocket.Satchel.Explode'),
  alacrity: dotaSound('Hero_Invoker.Alacrity', 'Wraith.RapidFire.Cast'),
  meteorCast: dotaSound('Hero_Invoker.ChaosMeteor.Cast', '', 'ult'),
  meteorImpact: dotaSound('Hero_Invoker.ChaosMeteor.Impact', 'Forge.Rocket.Barrage.Explode', 'ult'),
  meteorLoop: dotaSound('Hero_Invoker.ChaosMeteor.Loop', ''),
  meteorBurn: dotaSound('Hero_Invoker.ChaosMeteor.Damage', ''),
  meteorDestroy: dotaSound('Hero_Invoker.ChaosMeteor.Destroy', ''),
  blast: dotaSound('Hero_Invoker.DeafeningBlast', 'Priest.Slugshot.Cast'),
  wall: dotaSound('Hero_Invoker.IceWall.Cast', 'Kelvin.IceDome.Cast'),
  wallSlow: dotaSound('Hero_Invoker.IceWall.Slow', ''),
  forge: dotaSound('Hero_Invoker.ForgeSpirit', 'Inferno.FlameDash.Modifier.Start'),
  invoke: dotaSound('Hero_Invoker.Invoke', 'Damage.Send.Crit'),
  attack: dotaSound('Hero_Invoker.Attack', 'Magician.VexingBolt.Cast'),
  attackHit: dotaSound('Hero_Invoker.ProjectileImpact', 'Unicorn.Dazzling.Orb.Hit'),
} as const
