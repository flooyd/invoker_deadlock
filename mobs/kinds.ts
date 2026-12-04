// Unit kinds. className/unit pairs are ones Deadlock spawns alive outside a
// match (checked against modlock's data/dump/survey.json); stats are the mod's.
import { dotaFx } from '../core/dotafx'
import { dotaSound } from '../core/dotasound'
import { declare } from '../core/effects'
import { dotaPuppet } from '../core/puppet'
import { slow } from '../core/status'
import { ransackHit } from '../heroes/meepo/spells/ransack'
import type { UnitKind } from './ai'

/**
 * Lane creeps (mobs/creeps.ts): Dota's 2021 Radiant and Dire creeps on a
 * hidden trooper, three melee and one ranged a side. Immortal for now (the
 * user's request: targets to practise spells on), so their health is only
 * what a single hit must stay under. Dota's numbers scaled like the heroes'
 * (core/attack.ts attackPace): a hero swings within 220, a creep is smaller;
 * the ranged shot is slow enough to watch.
 */
const creepHealth = 20000
/** CreepSounds are a side's Dota sounds; written out in full, since scripts/dotasounds.mjs finds dotaSound('...') calls by their text. */
interface CreepSounds {
  readonly swing: string
  readonly hit: string
}
const fallbackFly = 'particles/abilities/unicorn/unicorn_ball_projectile.vpcf'
const melee = (side: string, look: UnitKind['look'], sounds: CreepSounds): UnitKind => ({
  id: `${side}_melee`,
  className: 'npc_trooper',
  unit: 'trooper_normal',
  health: creepHealth,
  speed: 290,
  range: 110,
  damage: 20,
  interval: 1,
  aggro: 1400,
  scripted: true,
  immortal: true,
  fightsUnits: true,
  windup: 0.35,
  swingSound: sounds.swing,
  hitSound: sounds.hit,
  look,
})
const ranged = (side: string, look: UnitKind['look'], fly: string, sounds: CreepSounds): UnitKind => ({
  id: `${side}_ranged`,
  className: 'npc_trooper',
  unit: 'trooper_normal',
  health: creepHealth,
  speed: 290,
  range: 450,
  damage: 22,
  interval: 1,
  aggro: 1400,
  scripted: true,
  immortal: true,
  fightsUnits: true,
  windup: 0.4,
  chest: 60,
  swingSound: sounds.swing,
  projectile: { fly, speed: 1100, impactSound: sounds.hit },
  look,
})

export const kinds = {
  trooper: {
    id: 'trooper',
    className: 'npc_trooper',
    unit: 'trooper_normal',
    health: 420,
    speed: 300,
    range: 150,
    damage: 18,
    interval: 1.1,
    aggro: 3000,
  },
  gangster: {
    id: 'gangster',
    className: 'npc_yakuza_gangster',
    unit: 'npc_yakuza_gangster',
    health: 600,
    speed: 270,
    range: 450,
    damage: 22,
    interval: 1.4,
    aggro: 3000,
  },
  neutral: {
    id: 'neutral',
    className: 'npc_trooper_neutral',
    unit: 'neutral_trooper_weak',
    health: 350,
    speed: 320,
    range: 140,
    damage: 14,
    interval: 1,
    aggro: 3000,
  },
  brute: {
    id: 'brute',
    className: 'npc_super_neutral',
    unit: 'npc_super_neutral',
    health: 2200,
    speed: 220,
    range: 200,
    damage: 60,
    interval: 2,
    aggro: 3000,
  },
  // Forge Spirit: a small fiery trooper on the caster's team.
  forgeSpirit: {
    id: 'forge_spirit',
    className: 'npc_trooper',
    unit: 'trooper_normal',
    health: 500,
    speed: 420,
    range: 600,
    damage: 34,
    interval: 0.9,
    aggro: 1800,
    tint: 0xff6a1a,
    hitFx: declare('particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
    bodyFx: dotaFx('particles/units/heroes/hero_invoker/invoker_forge_spirit_ambient.vpcf', 'particles/abilities/inferno/inferno_afterburn_debuff.vpcf'),
    // Dota's Forge Spirit rides the hidden trooper; the tint only shows if it can't spawn.
    look: dotaPuppet('forge_spirit'),
  },
  // Nature's Call: Nature's Prophet's treants, melee bruisers.
  treant: {
    id: 'treant',
    className: 'npc_trooper',
    unit: 'trooper_normal',
    health: 650,
    speed: 330,
    range: 150,
    damage: 38,
    interval: 1.2,
    aggro: 1800,
    tint: 0x6fb04a,
    look: dotaPuppet('treant'),
  },
  // Primal Split: Brewmaster's spirits (he becomes the Earth one himself).
  // Beastmaster's Razorback (the boar): spits poison that slows 34% for 3 s
  // (heroes/beastmaster/spells/summon_razorback.ts).
  razorback: {
    id: 'razorback',
    className: 'npc_trooper',
    unit: 'trooper_normal',
    health: 750,
    speed: 350,
    range: 550,
    damage: 75,
    interval: 1.25,
    aggro: 1800,
    scripted: true,
    fightsUnits: true,
    windup: 0.3,
    chest: 40,
    swingSound: dotaSound('Hero_Beastmaster.Attack', ''),
    projectile: {
      fly: dotaFx('particles/units/heroes/hero_beastmaster/beastmaster_boar_attack.vpcf', fallbackFly),
      speed: 1500,
    },
    look: dotaPuppet('beastmaster_beast'),
    onHit: (t) => slow(t.entity, 3, 0.66),
  },
  // Tempest Double: Arc Warden's electric copy, a ranged fighter with his
  // own Dota model, attack and its shot (heroes/arc_warden/spells/tempest_double.ts).
  tempestDouble: {
    id: 'tempest_double',
    className: 'npc_trooper',
    unit: 'trooper_normal',
    health: 1400,
    speed: 330,
    range: 625,
    damage: 55,
    interval: 0.9,
    aggro: 1800,
    scripted: true,
    fightsUnits: true,
    windup: 0.3,
    chest: 70,
    tint: 0x7fb8ff,
    swingSound: dotaSound('Hero_ArcWarden.Attack', ''),
    projectile: {
      fly: dotaFx('particles/units/heroes/hero_arc_warden/arc_warden_base_attack.vpcf', fallbackFly),
      speed: 900,
      impactSound: dotaSound('Hero_ArcWarden.ProjectileImpact', ''),
    },
    bodyFx: dotaFx('particles/units/heroes/hero_arc_warden/arc_warden_tempest_buff.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
    look: dotaPuppet('arc_warden'),
    followsOwner: 400,
    controllable: true,
  },
  // Spawn Spiderlings: Broodmother's young, hatched from a unit that dies
  // under the spell (heroes/broodmother/spells/spawn_spiderlings.ts). Dota's
  // top level: 325 health, 30.5 damage, 40 s.
  spiderling: {
    id: 'spiderling',
    className: 'npc_trooper',
    unit: 'trooper_normal',
    health: 325,
    speed: 400,
    range: 110,
    damage: 30,
    interval: 1,
    aggro: 1800,
    scripted: true,
    fightsUnits: true,
    windup: 0.3,
    hitSound: dotaSound('Hero_Broodmother.SpawnSpiderlingsImpact', ''),
    bodyFx: dotaFx('particles/units/heroes/hero_broodmother/broodmother_spiderling_ambient.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
    look: dotaPuppet('spiderling'),
  },
  // Phantasm: Chaos Knight's illusions (heroes/chaos_knight/spells/phantasm.ts),
  // melee copies with his model and swing that hit as hard as he does and
  // die fast (Dota: 100% damage dealt, 350% taken, 30 s).
  phantasm: {
    id: 'phantasm',
    className: 'npc_trooper',
    unit: 'trooper_normal',
    health: 600,
    speed: 340,
    range: 150,
    damage: 60,
    interval: 1.2,
    aggro: 1800,
    scripted: true,
    fightsUnits: true,
    windup: 0.4,
    swingSound: dotaSound('Hero_ChaosKnight.PreAttack', ''),
    hitSound: dotaSound('Hero_ChaosKnight.Attack', ''),
    bodyFx: dotaFx('particles/units/heroes/hero_chaos_knight/chaos_knight_ambient.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf'),
    look: dotaPuppet('chaos_knight'),
    followsOwner: 400,
    controllable: true,
  },
  // Divided We Stand: Meepo's clones (heroes/meepo/spells/divided_we_stand.ts),
  // melee copies with his model, swing and Ransack. They walk after him when
  // nothing is near, throw Earthbind, Poof with him, and Tab takes one over
  // (core/control.ts). Dota: each is a full Meepo with his stats.
  meepoClone: {
    id: 'meepo_clone',
    className: 'npc_trooper',
    unit: 'trooper_normal',
    health: 900,
    speed: 330,
    range: 150,
    // His 49, plus the 16 Ransack steals from a hero.
    damage: 65,
    interval: 1,
    aggro: 1200,
    scripted: true,
    windup: 0.38,
    swingSound: dotaSound('Hero_Meepo.PreAttack', ''),
    hitSound: dotaSound('Hero_Meepo.Attack', ''),
    look: dotaPuppet('meepo'),
    onHit: (t, u) => ransackHit(u.owner, t, u.npc.entity),
    followsOwner: 350,
    controllable: true,
  },
  brewStorm: {
    id: 'brew_storm',
    className: 'npc_trooper',
    unit: 'trooper_normal',
    health: 700,
    speed: 380,
    range: 550,
    damage: 42,
    interval: 1,
    aggro: 1800,
    tint: 0x7fd8ff,
    look: dotaPuppet('brewmaster_windspirit'),
  },
  brewFire: {
    id: 'brew_fire',
    className: 'npc_trooper',
    unit: 'trooper_normal',
    health: 900,
    speed: 400,
    range: 160,
    damage: 70,
    interval: 0.9,
    aggro: 1800,
    tint: 0xff7a2e,
    hitFx: declare('particles/abilities/inferno/inferno_afterburn_explode.vpcf'),
    look: dotaPuppet('brewmaster_firespirit'),
  },
  brewVoid: {
    id: 'brew_void',
    className: 'npc_trooper',
    unit: 'trooper_normal',
    health: 800,
    speed: 360,
    range: 160,
    damage: 50,
    interval: 1,
    aggro: 1800,
    tint: 0x9a6bff,
    look: dotaPuppet('brewmaster_voidspirit'),
  },
  // Radiant's melee idle isn't tagged ACT_DOTA_IDLE, so the catalogue missed it.
  radiantMelee: melee('radiant', dotaPuppet('creep_2021_radiant_melee', { idle: 'idle', run: 'run' }), {
    swing: dotaSound('Creep_Good_Melee.PreAttack', ''),
    hit: dotaSound('Creep_Good_Melee.Attack', ''),
  }),
  radiantRanged: ranged('radiant', dotaPuppet('creep_2021_radiant_ranged'), dotaFx('particles/base_attacks/ranged_goodguy.vpcf', fallbackFly), {
    swing: dotaSound('Creep_Good_Range.Attack', ''),
    hit: dotaSound('Creep_Good_Range.ProjectileImpact', ''),
  }),
  direMelee: melee('dire', dotaPuppet('creep_2021_dire_melee'), {
    swing: dotaSound('Creep_Bad_Melee.PreAttack', ''),
    hit: dotaSound('Creep_Bad_Melee.Attack', ''),
  }),
  direRanged: ranged('dire', dotaPuppet('creep_2021_dire_ranged'), dotaFx('particles/base_attacks/ranged_badguy.vpcf', fallbackFly), {
    swing: dotaSound('Creep_Bad_Range.Attack', ''),
    hit: dotaSound('Creep_Bad_Range.ProjectileImpact', ''),
  }),
} satisfies Record<string, UnitKind>

export type KindId = keyof typeof kinds
