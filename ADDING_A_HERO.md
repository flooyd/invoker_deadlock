# Adding a hero

A hero has two halves: its **model** (Dota assets compiled for Deadlock,
never committed) and its **code** (`heroes/<id>/`). Either half works without
the other: a hero with no model plays as the stock hero underneath it, and a
model with no hero code can still stand as an NPC.

## 1. The model

1. Run `node assets/build.mjs <hero>`. Use Dota's model folder name (`furion`,
   `nevermore`, `zuus`) or a common name (`natures_prophet`, `shadow_fiend`,
   `zeus`); the aliases are at the top of `build.mjs`. Run
   `tools/dota-export/bin/dota-export list models/heroes/` to see every
   folder. While Deadlock is open, add `--no-mount`; `./play.sh` copies the
   models in at the next start.
2. The script does everything, with no Source 2 Viewer needed:
   - if the hero isn't in
     `~/modlock-tools/content/citadel_addons/invoker/models/heroes/<hero>/`
     yet, it decompiles the models from Dota's pak, the same way Source 2
     Viewer's "Decompile & export" does (`--export` redoes this). A hand
     export from Source 2 Viewer into that folder works too;
   - sorts the export into the base model, body parts (head, wings, weapon,
     cape: no animations, shared bones), units (summons, spirits) and props;
   - merges the parts into `<hero>_full.vmdl`, since a prop draws one model;
   - strips the pose-driven lean layers (`turns`, `idle_to_run_pose`), which
     tilt a prop that never sets pose parameters;
   - converts each material to Deadlock's `pbr.vfx` with
     `tools/dota-export`;
   - compiles and regenerates `core/models.gen.ts`;
   - **makes the hero playable**: if `heroes/<hero>/` doesn't exist, it runs
     `node scripts/new-hero.mjs <hero> --from-dota`. That reads the hero's
     kit from Dota's datafeed: the first 3 basic abilities plus the ultimate,
     with their radius, damage, range, cooldown, description and icon. It
     writes placeholder spells, and `/hero <hero>` plays it. An existing
     folder is never touched;
   - compiles the ability icons (`scripts/icons.mjs`) and mounts.
3. Check `core/models.gen.ts`. The new entry shows the resource path and
   guessed `idle`, `run`, `attack`, `death` and `spawn` sequences, plus every
   sequence name. If a guess is wrong, try names in game with `/anim <name>`
   and override them in code; never edit the generated file.
4. Restart `modlock dev` (`./play.sh`). New models only load at start.

Gotchas are in `NOTES.md` under "Dota model pipeline".

## 2. The code

`build.mjs` already scaffolded `heroes/<hero>/` from Dota's data (above).
Each placeholder spell has the real ability's description and values in a
comment at its top; replace the placeholder body with the real effect. For a
hero with no Dota model, or a custom kit, scaffold by hand:

```
node scripts/new-hero.mjs <id> --from-dota        # kit from Dota's datafeed
node scripts/new-hero.mjs <id> "<Name>" --base hero_gigawatt --spells "A,B,C,D"
```

This writes `heroes/<id>/index.ts`, a `simpleHero`, with Ability 1-4 casting
the four spells (a fifth goes on Item 4, V). It also writes one placeholder spell per file in
`heroes/<id>/spells/` and registers the hero in `heroes/index.ts`.
`/hero <id>` switches to it in game. `/<id> cast 1` casts a spell for free,
and `/<id> refresh` resets cooldowns.

Then replace each placeholder with the real ability. Write spells as
`SimpleSpell`, which gets `ctx.hero` for state, channels, toggles, passives,
recasts and model swaps (NOTES.md, "Hero runtime"). Use Dota's own particle
through `dotaFx(path, deadlockFallback)` and `play(...)` (NOTES.md, "Dota
particles"), then run `node scripts/particles.mjs --code`. Check the sound
names with `node scripts/sounds.mjs`.

The ten data-driven Dota heroes cover most kits:

| Shape | Example | Building blocks |
|---|---|---|
| wall of solid props | furion `sprout.ts` | `model({ solid: true }, seconds)`, `root` |
| channel, then teleport | furion `teleportation.ts` | `hero.channel`, `player.teleport` |
| summons (with Sprout's trees as spots) | furion `nature_s_call.ts` | `spawnUnit(kinds.treant, ...)` |
| bouncing chain | furion `wrath_of_nature.ts` | `enemiesOf`, `after`, `follow` |
| projectile with a recast | puck `illusory_orb.ts` | `recast`, `manualCooldown`, a CP4 marker |
| blink + area | puck `waning_rift.ts` | `groundPoint`, `teleport`, `silence` |
| invulnerable moment | puck `phase_shift.ts` | `player.freeze`, `incoming → 0`, `look.setAlpha` |
| tether that snaps | puck `dream_coil.ts` | `addTicker`, follow CP1/CP2 |
| thrown, then a burning pool | brewmaster `cinder_brew.ts` | `after(flight)`, ticker burn |
| passive crit + dodge, active stance | brewmaster `drunken_brawler.ts` | `modifyAttack`, `incoming`, `note` |
| become another model + allies | brewmaster `primal_split.ts` | `swapModel`, `setAttackAnims`, `spawnUnit` |
| hook and drag | pudge `meat_hook.ts` | `trace`, `nearSegment`, `push` |
| toggle aura | pudge `rot.ts` | state + `frame` + `note('ON')` |
| channel on a target | pudge `dismember.ts` | `pickTarget`, `hero.channel` `tick` |
| cooldown passive | crystal_maiden `arcane_aura.ts` | `passive`, `cooldownScale` |
| channelled storm | crystal_maiden `freezing_field.ts` | `hero.channel`, random blasts |
| charges | sniper `shrapnel.ts`, earth_spirit `stone_remnant.ts` | state `{ left, next }`, `manualCooldown`, `note` |
| fifth spell on Item 4 (V) | earth_spirit `index.ts` | a fifth entry in `spells` |
| world objects the kit shares | earth_spirit `remnants.ts` | `Puppet.stand`, `move`, `hero.state` |
| roll the hero along the ground | earth_spirit `rolling_boulder.ts` | channel `still: false`, `player.move` per tick, `stopChannel` |
| kick or pull a thing that hits along its path | earth_spirit `boulder_smash.ts`, `geomagnetic_grip.ts` | `slide`, `inRadius`, `push`, `silence` |
| spin around the hero while moving | juggernaut `blade_fury.ts` | timed state + `frame`, `holdAttack`, looping anim |
| a crit shared by attacks and spells | juggernaut `blade_dance.ts` | an exported roll the other spells call |
| a summon that follows and heals | juggernaut `healing_ward.ts` | `Puppet.stand`, `move`, `player.heal` |
| leap between enemies, untouchable | juggernaut `omnislash.ts` | channel, `player.move`, `incoming -> 0` |
| throw an enemy | tiny `toss.ts` | `lift` + `push`, damage on landing |
| hold an item: new model, then a recast throws it | tiny `tree_grab.ts` | `swapModel`, `setAttackAnims`, `recast`, `manualCooldown` |
| a level-only passive at its top level | tiny `grow.ts` | `frame` + `setAttackSpeed`, `modifyAttack`, `incoming` |
| curse that freezes unless the target runs | ancient_apparition `cold_feet.ts` | per-target state, distance check, `stun` |
| an area that amplifies your other spells | ancient_apparition `ice_vortex.ts` | exported `iceAmp()` |
| an autocast attack modifier the key toggles | ancient_apparition `chilling_touch.ts` | `modifyAttack` + `startCooldown`, `recast: () => true` |
| tracer, then release; execute below a threshold | ancient_apparition `ice_blast.ts` | `recast`, `unitOf().npc.read()` |
| projectiles that fly to every unit around | necrolyte `death_pulse.ts` | `inRadius`, `alliedHeroes`, follow CP1, `after(distance/speed)` |
| % max-health aura | necrolyte `heartstopper_aura.ts` | `passive`, `frame` ticks, `vitals` |
| ethereal form | necrolyte `ghost_shroud.ts` | `holdAttack`, `incoming`, `look.setAlpha`, `Marks` |
| damage from missing health | necrolyte `reapers_scythe.ts` | `stun`, `after`, `vitals` |
| buff an ally under the crosshair (or self) | legion_commander `press_the_attack.ts` | `alliedHeroes`, `cleanse`, `haste`, `player.heal` |
| counter-attack every Nth hit | legion_commander `moment_of_courage.ts` | `incoming` + `findTarget(hit.attacker)` |
| force a fight; win a permanent bonus | legion_commander `duel.ts` | `taunt`, `root`, `silence`, `modifyAttack` |
| stacking debuff with a counter | bristleback `viscous_nasal_goo.ts` | per-target state, `Marks`-like particles, exported `gooAmp` |
| damage cut by direction, procs a spell | bristleback `bristleback.ts` | `incoming`, attacker vs `eyeAngles` |
| stacks from casting your other spells | bristleback `warpath.ts` | exported `warpathStack()` the spells call |
| ground line that flings units up | lion `earth_spike.ts` | self-flying particle (CP1 velocity), `addTicker`, `nearSegment`, `lift` |
| turn a unit into another model | lion `hex.ts` | `createModel` + `SetParent`, `lookOnPawn`, `disarm` |
| drain channel (mana as cooldowns) | lion `mana_drain.ts` | `hero.channel`, `cooldownLeft`/`startCooldown` |
| taunt everyone around, take less meanwhile | axe `berserkers_call.ts` | `taunt` + `root` + `silence`, `incoming` |
| proc on every Nth hit taken | axe `counter_helix.ts` | `incoming`, per-attacker count, exported `spin` |
| execute below a threshold, refund on a kill | axe `culling_blade.ts` | `vitals`, `manualCooldown`, `haste` allies |
| cask that bounces between enemies | witchdoctor `paralyzing_cask.ts` | `core/homing.ts` `homing`, chained `arrive` |
| heal toggle around you | witchdoctor `voodoo_restoration.ts` | Rot's toggle state, `alliedHeroes`, `player.heal`, `loopSound` |
| curse that bursts with health lost | witchdoctor `maledict.ts` | `addTicker` per target, `vitals`, `Marks` |
| channelled turret at a point | witchdoctor `death_ward.ts` | `hero.channel` + a `declare`d prop `model`, `homing` |
| grab and throw over your shoulder | marci `dispose.ts` | `push` + `lift` for mobs, `stun` for heroes, `after` |
| leap, off an ally if there is one | marci `rebound.ts` | `player.teleport`, `alliedHeroes`, `after` |
| lifesteal + damage barrier | marci `bodyguard.ts` | `modifyAttack`, `attackHit`, `incoming` |
| combo of N fast attacks ending in a pulse | marci `unleash.ts` | `setAttackSpeed`, `setAttackAnims`, `attackHit`, `holdAttack` |
| damage only while the target is alone | arc_warden `flux.ts` | `addTicker`, `inRadius` around the target |
| field that speeds you and dodges outside hits | arc_warden `magnetic_field.ts` | `frame` + `setAttackSpeed`, `incoming` + `findTarget(hit.attacker)` |
| waiting mine that hunts the first enemy | arc_warden `spark_wraith.ts` | `addTicker`, `homing`, exported `callWraith` |
| an AI copy of yourself | arc_warden `tempest_double.ts` | `spawnUnit(kinds.tempestDouble, ...)`, `frame` casts for it |
| heal an ally or hurt an enemy, paid in your health | abaddon `mist_coil.ts` | `homing` with `team: -1` for an ally, `damage` on yourself |
| barrier that bursts when it breaks | abaddon `aphotic_shield.ts` | `incoming`, `frame` for expiry, `inRadius` burst |
| on-hit curse that quickens you | abaddon `curse_of_avernus.ts` | `attackHit`, one shared ticker, `setAttackSpeed` |
| damage heals instead; casts itself below a threshold | abaddon `borrowed_time.ts` | `incoming` + `cooldownLeft`/`startCooldown` |
| ground that burns and weakens | alchemist `acid_spray.ts` | `addTicker`, `modifyAttack` for the amp |
| charge, then throw; blows up if held | alchemist `unstable_concoction.ts` | `recast`, `manualCooldown`, `frame` timer, `homing` |
| stacking on-hit slow | alchemist `corrosive_weaponry.ts` | `attackHit`, exported `corrode` |
| rage: attack speed, regen, new swings | alchemist `chemical_rage.ts` | `setAttackSpeed`, `setAttackAnims`, `frame` heals |
| mana burn without mana | antimage `mana_break.ts` | pretend mana pools per unit (`manaOf`, `burnMana`) |
| teleport | antimage `blink.ts` | `player.teleport`, start and end particles |
| block and reflect | antimage `counterspell.ts` | `incoming` + `hurt(hit.attacker)` |
| damage from missing mana | antimage `mana_void.ts` | `manaOf` from Mana Break |
| sleep that damage breaks (but not yours) | bane `nightmare.ts` | `vitals` each tick, exported `baneTouched` |
| weaken a foe's blows on you | bane `enfeeble.ts` | `incoming` keyed on `hit.attacker` |
| channelled disable on a unit | bane `fiends_grip.ts` | `hero.channel` + `stun` each tick |
| stacking amp from a spammable spell | batrider `sticky_napalm.ts` | per-unit stacks, exported `napalmBonus` |
| a trail that burns | batrider `firefly.ts` | `frame` records points, `enemiesOf` near any |
| drag a unit behind you | batrider `flaming_lasso.ts` | `addTicker` + `push` toward a point behind |
| two returning projectiles on bows | beastmaster `wild_axes.ts` | `Played.move` along a path, hit-once sets |
| a summon with an on-hit effect | beastmaster `summon_razorback.ts` | `kinds.razorback` with `onHit` |
| flying summons the mod flies | beastmaster `summon_raptors.ts` | a `declare`d `model`, `move` each frame, `playLoop`/`playOnce` |
| stun the target, shove aside the path | beastmaster `primal_roar.ts` | `nearSegment`, `push` sideways |
| self buff that costs health, amps your spells | blood_seeker `bloodrage.ts` | `setAttackSpeed`, `hurtSelf`, exported `bloodAmp` |
| delayed area that silences | blood_seeker `blood_rite.ts` | `after`, `silence`, `Marks` lifted overhead |
| speed while enemies are wounded | blood_seeker `thirst.ts` | `passive`, `enemiesOf` + `vitals`, `haste` |
| damage by distance the target moves | blood_seeker `rupture.ts` | per-target last position, `flatDistance` each tick |
| a projectile that bounces between marked units | bounty_hunter `shuriken_toss.ts` | recursive `homing`, exported `isTracked` |
| next blow bonus on a recharge | bounty_hunter `jinada.ts` | `modifyAttack` + `startCooldown`, `setAttackAnims` when ready |
| invisibility broken by attacking or casting | bounty_hunter `shadow_walk.ts` | `MODIFIER_STATE_INVISIBLE_TO_ENEMY`, `afterCast`, `modifyAttack` stun |
| mark that makes a unit take more from you | bounty_hunter `track.ts` | module map + exported `trackAmp` |
| attack lifesteal buff | broodmother `insatiable_hunger.ts` | `modifyAttack` heals the dealt amount |
| persistent zones that speed you | broodmother `spin_web.ts` | per-hero list of `Played`, oldest removed, `haste` inside |
| on-hit slow and a miss chance on you | broodmother `incapacitating_bite.ts` | `attackHit` + `incoming` keyed on `hit.attacker` |
| summons hatch when the target dies | broodmother `spawn_spiderlings.ts` | `vitals`/`findTarget` each frame, `spawnUnit(kinds.spiderling)` |
| windup, then stomp | centaur `hoof_stomp.ts` | `holdAttack`, `after`, `inRadius` at the pawn's spot then |
| hurt yourself as much as them (never fatal) | centaur `double_edge.ts` | `hurtSelf` |
| return damage to attackers | centaur `retaliate.ts` | `incoming` + `hurt(hit.attacker)`, per-attacker gap |
| team charge that tramples | centaur `stampede.ts` | `pawns()` of the team, `haste`, trampled-once set |
| random stun and damage | chaos_knight `chaos_bolt.ts` | `homing`, one roll for both |
| pull a target to you and blink beside it | chaos_knight `reality_rift.ts` | `placeAt` (mob or hero), `player.teleport` |
| random crits with lifesteal | chaos_knight `chaos_strike.ts` | `modifyAttack` |
| illusions | chaos_knight `phantasm.ts` | `spawnUnit(kinds.phantasm)`, exported `phantasms` |
| slow and amp from a homing bolt | chen `penitence.ts` | `homing`, `modifyAttack` on the penitent |
| convert an enemy creep; recall your creeps | chen `holy_persuasion.ts` | `removeUnit` + `spawnUnit` of a mortal copy kind on your team, `placeAt` |
| aura heal plus a blessing on an ally or you | chen `divine_favor.ts` | `alliedHeroes`, `incoming`, ally heal over time |
| global heal with a heal over time | chen `hand_of_god.ts` | `pawns()` of the team, `player.heal` each tick |
| net thrown at a point that roots | meepo `earthbind.ts` | self-steering particle to a `marker` (CP1/CP4, CP2.x speed), `root`, `Marks` |
| channel, then every copy teleports to one | meepo `poof.ts` | `hero.channel`, `player.teleport`, unit `position` + `npc.move`, damage at both ends |
| on-hit steal that heals the other copies | meepo `ransack.ts` | `modifyAttack`, a kind's `onHit`, `npc.setHealth` |
| permanent copies that follow you; Tab swaps into one | meepo `divided_we_stand.ts` | `spawnUnit` of a kind with `followsOwner` and `controllable`, `frame` re-calls after a respawn, `core/control.ts` |
| a wave along the ground that hits each enemy once | lina `dragon_slave.ts` | self-flying particle (CP1 velocity) + `nearSegment` each tick on the same line |
| delayed area stun with a warning circle | lina `light_strike_array.ts` | `groundPoint`, `after`, `inRadius`, `stun` |
| passive stacks from your own spell hits | lina `fiery_soul.ts` | exported `stoke(hero)`, `hero.state`, `setAttackSpeed`, `haste` |
| beam from the hand to a unit | lina `laguna_blade.ts` | `HandPoints` synced in `frame`, `pickTarget`, delayed `hurt` |
| chain that leaps to the nearest unstruck enemy | zuus `arc_lightning.ts` | recursive `after` + `inRadius`, particle `follow` CP1 |
| strike from the sky on a unit or the ground | zuus `lightning_bolt.ts` | `pickTarget`, else the hero nearest a `groundPoint` |
| leap that shocks the nearest enemy | zuus `heavenly_jump.ts` | `player.move` each tick in an arc, `trace` stops it at walls |
| global strike on every enemy hero | zuus `thundergods_wrath.ts` | `enemiesOf(team)` filtered to heroes |
| innate bonus on every spell hit | zuus `static_field.ts` | `zap()` wraps `hurt` with `vitals` before the hit |
| homing projectile that amps attacks on its target | tidehunter `gush.ts` | `homing`, `addHitFilter` (kind 'attack') |
| damage block and a dispel after enough damage | tidehunter `kraken_shell.ts` | `addHitFilter` for the mod's hits + `incoming` for the game's, `cleanse` |
| area that weakens enemies' attacks | tidehunter `anchor_smash.ts` | `addHitFilter` on the attacker, `incoming` |
| expanding ring that lifts and stuns | tidehunter `ravage.ts` | ticker growing `inRadius`, `lift`, `stun` |
| pull enemies to a point over time | dark_seer `vacuum.ts` | ticker with `placeAt` each frame (mobs and heroes, `floorAt`), `stun`; game units only stunned |
| damaging aura on an ally, a unit or self | dark_seer `ion_shell.ts` | `friendUnderAim`/`bodyAt` (dark_seer/bodies.ts), a ticker on the bearer, `repeatSound` |
| haste an ally or self, with its own run | dark_seer `surge.ts` | `haste` refreshed by a ticker; `look.options = { ...own, run: 'surge_run_anim' }`, then restore |
| wall that copies enemy heroes crossing it | dark_seer `wall_of_replica.ts` + `replica.ts` | crossing test on `pawns()`, `lookOnPawn(e).options` + `dotaAttacks` make a UnitKind at runtime, `spawnUnit` |
| pulses that hit a random enemy near you | rattletrap `battery_assault.ts` | ticker every 0.7 s, `inRadius`, random pick, mini-`stun` |
| ring that keeps enemies in and shoves those outside | rattletrap `power_cogs.ts` | cog models, `placeAt` back to the ring's edge each frame, a push on touch |
| global rocket to the crosshair | rattletrap `rocket_flare.ts` | tracking particle (CP2.x speed), `later` burst, `inRadius`, `root` |
| hook that reels you to what it catches | rattletrap `hookshot.ts` | channel moving the player each frame, latch test along the line, `stun` on arrival |
| autocast attack modifier toggled by its key | clinkz `searing_arrows.ts` | toggle + `modifyAttack` with its own projectile; filtered out of the AI's spells (clinkz/index.ts) |
| consume a creep or a summon for a health pool | clinkz `death_pact.ts` | charges, a shield pool from `incoming` + `addHitFilter` |
| invisibility that ends in summons | clinkz `skeleton_walk.ts` + `archers.ts` | MODIFIER_STATE_INVISIBLE_TO_ENEMY, `haste`, immobile `spawnUnit` archers |
| field of brambles that root on touch | dark_willow `bramble_maze.ts` | bramble markers, ticker latch test, `root` + damage over time |
| untargetable that charges a bigger hit | dark_willow `shadow_realm.ts` | invisible state, hit filter zeroing attacks, `modifyAttack` bonus by time hidden |
| delayed stun on a target | dark_willow `cursed_crown.ts` | `pickTarget`, `later` 4 s, `inRadius` + `stun` |
| orbiting companion that zaps the nearest enemy | dark_willow `bedlam.ts` | marker moved by a ticker around the hero, nearest enemy every 0.25 s |

`heroes/common.ts` has `pickTarget` (the enemy under the crosshair or near
the aim line), `groundPoint` (the floor at the crosshair, clamped to range),
`chest`, `handOf`, `vitals` (any unit's health), `alliedHeroes`, `hurtSelf`
(damage yourself, stopping at 1 health) and `placeAt` (move a mob or a hero
to a point at once). A spell's `afterCast(spellId, ctx)` hook hears every cast
of the hero's spells (Shadow Walk ends on them).

Invoker's spells (`heroes/invoker/spells/`) cover the rest:

| Shape | Example | Building blocks |
|---|---|---|
| point blast | `sun_strike.ts` | `groundAt(ctx.aim(r).point)`, `inRadius`, `hurt` |
| moving thing that hits along its path | `tornado.ts`, `chaos_meteor.ts` | `addTicker`, `floorAt`, `inRadius`, `inAreas` |
| burning ground | `chaos_meteor.ts` | `inAreas` with patches |
| stun or slow | `cold_snap.ts`, `ice_wall.ts` | `core/status.ts` |
| buff on self | `alacrity.ts`, `ghost_walk.ts` | `giveEntityModifier`, `player.giveModifier` |
| summons | `forge_spirit.ts` | `spawnUnit` with a kind whose `look` is `dotaPuppet(...)` |
| projectile | `attack.ts` | `core/projectile.ts` `launch` |
| homing projectile (always arrives) | witchdoctor `paralyzing_cask.ts` | `core/homing.ts` `homing` |

Rules every spell follows:

- **Damage goes through `hurt(player, victim, amount, 'Spell part')`.** That
  credits the kill to the player, and the label feeds `/dmg` and the
  self-test tally.
- **Floors come from `floorAt`, not modlock's `ground()`.** `ground()` starts
  inside unit bodies and returns nothing under a mob.
- **Effects are declared.** Declare particle and model paths with
  `declare(path)` at module level, so `onStart` precaches them.
- **Effects get a size.** Most Deadlock area particles need `sized(radius)`;
  see "Effect sizes" in `NOTES.md`.
- **`cast` returns `true`, or a reason string.** A reason shows on the HUD and
  starts no cooldown.
- **`icon: dotaIcon('<dota ability name>')` puts the Dota icon in the HUD
  slot.**
  - `node scripts/icons.mjs` compiles every icon the code names into the mod's
    `content/images/` (NOTES.md, "Ability icons"). `build.mjs` and
    `new-hero.mjs` run it.
  - New icons show after a `modlock dev` restart. Until then the slot shows
    the spell's name.
  - Never point an image at a web URL: the host refuses the whole HUD.

A hero whose keys don't map one spell per key, such as Invoker's orbs and
Invoke, writes its own `HeroInstance`. See `heroes/invoker/index.tsx` and the
contract in `heroes/hero.ts`.

## 3. Check it

- `node scripts/selftest.mjs` runs headless, with no game open. Don't run it
  while the user's own `modlock dev` is live (`.claude/skills/live-session`,
  `.claude/skills/selftest`). It casts Invoker's spells, then plays every
  other registered hero: two auto attacks, a fifth spell if it has one, then
  keys 1-4 at a brute (in melee reach for melee heroes). A spell whose second
  press does the work (a release, a throw) needs its key in `recasts` in
  `test/selftest.ts`. It prints `[selftest] dmg <hero> ...` per
  spell and `Attack`, `NO DAMAGE` when nothing landed, and `<hero> summons
  ...` for spawned units, flagging any without their model.
- `modlock build` type-checks.

## Standing NPCs

Every registered hero with a built model stands in the fan in front of the
player automatically (`setStandees` in `main.ts`, `world/npcs.ts`), and says
its Dota spawn lines when you aim at it and press R once `node
scripts/voice.mjs <hero>` has built them. `/npcs reset` places them around
you again. See `.claude/skills/npcs-and-summons`.
