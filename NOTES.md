# Notes

Working notes for Invoker in Deadlock. Built and tested against **Modlock
v0.1.116** on 2026-11-27. When a Deadlock or Modlock update breaks something,
write down what broke and the fix under "Breakages" at the bottom.

Valve owns every Dota asset used here. This is a private fan project: nothing
containing Dota assets gets published or committed. `assets/` holds scripts
only.

## How it runs

```
node assets/build.mjs <hero>  # export from Dota if missing, prepare, compile, catalogue, mount
./play.sh                     # copy the models in, then `modlock dev` (game + local server, reloads on save)
./play.sh --unmount           # remove the models from Deadlock before playing normal matches
node scripts/selftest.mjs  # headless: a bot plays Invoker, prints the interesting log lines, exits
node scripts/new-hero.mjs <id> "<Name>" --spells "A,B,C,D"   # scaffold a hero (ADDING_A_HERO.md)
node scripts/particles.mjs --code   # Dota particles the code names (dotaFx, dotaOnly)
node scripts/dotasounds.mjs         # Dota sounds the code names (dotaSound)
```

`scripts/selftest.mjs` wraps `modlock dev --json --no-game --watch=false --
selftest`, which never exits on its own. The wrapper closes stdin when it sees
`[selftest] done` (or after 240 s), and the server then stops.

**Don't run it while the user's own `modlock dev` is live.** A second dev
session rewrites or removes the `// MODLOCK DEV` block in gameinfo.gi, and the
two fight over port 4320. Check first (live-session skill).

Saving any `.ts` file hot-reloads the user's live session, so half-finished
edits show up in their game.

## Open questions, answered

**Q1. Getting the model onto a hero.** Swapping the pawn's model (`SetModel`)
would T-pose, since Dota models have no Deadlock animgraph. Instead
`core/look.ts` does this:

- It hides the stock hero with `m_nRenderMode` = 1 and alpha 0 in
  `m_clrRender`. These are the same `writeField`s as Modlock's
  `js/src/kit/puppet.ts`.
- It places `models/heroes/invoker/invoker_full.vmdl` with `createModel`, which
  makes a non-solid `prop_dynamic_override` with `use_animgraph` off. See
  `src/render/world_effect_game_factory.cc` in the Modlock repo.
- It parents the model with `fireInput(model, 'SetParent', {text:'!activator'}, pawn)`,
  the same call `js/src/kit/racegate.ts` makes.
- It drives animation with the `SetAnimationLooping`,
  `SetDefaultAnimationLooping`, `SetIdleAnimationLooping`,
  `SetAnimationNotLooping` and `SetPlaybackRate` inputs.

Self-test result: `createModel` returns an entity and `SetParent` returns true.
Hitboxes stay Seven's.

**Q2. Materials.** Compiled with Deadlock's shaders (pbr.vfx, NPR flag). No
material errors in `build/server.log`. The client side is still to be confirmed
by eye.

**Q3. Loading custom content.** Modlock's own `content/` folder doesn't fit. It
serves files under `models/<slug>-<digest>/` (see `project/content.go`), and
compiled models keep their original material paths, so the model can't find
its own materials. Instead, `scripts/mount.mjs` copies the compiled addon to
`Deadlock/game/citadel/invoker_local` and adds a `// INVOKER LOCAL BEGIN/END`
`Game` search path to `gameinfo.gi`. This uses the same format as Modlock's
`// MODLOCK DEV BEGIN` block, and the two coexist. The first run backs up the
file to `gameinfo.gi.before-invoker`. The `modlock dev` server's path list
shows `GAME ...\citadel\invoker_local\`, and the client reads the same
`gameinfo.gi`.

**Q4. NPC AI.** Spawned `npc_trooper`, `npc_trooper_neutral`,
`npc_yakuza_gangster` and `npc_super_neutral` units attack heroes and enemy
units on their own. The self-test counted native hits from every kind. They
don't chase outside a lane: the log fills with `GetPathToSpawn queueing invalid
movement task`. So `mobs/ai.ts` defaults to **hybrid**. The mod walks each mob
to its target with `npc.move` and `trace`-based ground and wall checks, then
leaves the attack to the game. The mod deals the hit only when no native hit
has landed for 3 s. `/ai script|native|hybrid` switches modes.

## API facts learned the hard way

- `player.holdModifier('modifier_speed_boost')` fails with "the hero has no
  ability to apply the modifier". `giveEntityModifier(entity, name, seconds)`
  accepts standalone modifiers (`modifier_citadel_stunned`,
  `modifier_debug_slow`, `modifier_speed_boost`), so Wex refreshes a
  1-second boost every 0.5 s.
- `player.giveModifier('citadel_ability_wraith_rapidfire/modifier_rapidfire', s)`
  is accepted. This is how ability-scoped modifiers get borrowed (Alacrity).
- Calling `remove()` twice on a world object logs "no object has that
  identifier". Give an effect either a timer or a manual removal, not both.
- Damaging an entity that just died logs "the entity is not alive". This is
  harmless and happens with Tornado's delayed hit.
- A bot's `pawn.hero` reads 0 for a moment after it spawns, so don't use
  `hero !== 0` as an "alive" test.
- `precache()` only counts during `onStart`. A hot reload doesn't load new
  resources until the next map change, so after adding a particle, restart
  `modlock dev`.
- The mod's own `damage()` hits don't come back through its `onDamage`.
  `onDamaged` arrives on the frame after each hit.
- One key press can arrive as two `onInput` presses. Modlock hears presses
  from both the input hook and the command stream, and merges them only
  within 2 ticks (`GameServices::Record` in `src/wasm/game_services_input.cc`).
  Deadlock queues commands 2 ticks deep, so the copies can land just past that
  window. `core/keys.ts` (`PressFilter`) drops a repeat press while the key is
  held or within 80 ms. `/inputlog` shows raw events in chat.
- Bots have no `cameraPosition`. `core/aim.ts` falls back to `eyePosition`.
- In Git Bash, set `MSYS_NO_PATHCONV=1` before piping `/commands` into
  `modlock dev --sandbox`, or the shell turns them into file paths.
- Unit bodies are solid to traces. Modlock's `ground()` is one trace against
  solid|playerClip, and it returns undefined when it starts inside a mob, so
  spells and mob steps that used it stopped dead under or beside a unit.
  `floorAt(point, above, below)` in `core/aim.ts` traces with `exclude` set
  to the NPC, player, hero and trooper layers, and `groundAt` tries it first.
  Use `floorAt` for anything that walks or rolls.
- A bot's `teleport` angles don't stick, because its controller turns it
  back, and a bot has no camera. So the self-test aims along an open yaw it
  measures (`openYaw`) instead of the bot's facing.
- `entityPosition(entity)` returns absolute `{position, facing, velocity}`.
  `WorldObject.move` on a parented prop sets its *local* offset and angles.
- Stock heroes for `precache({heroes})` are listed in Modlock's
  `js/src/heroes.ts`. Particle folders use other internal names (`pocket`,
  `kali`, `architect`, `engineer`), which aren't hero names.

## Floating orbs

`heroes/invoker/orbfx.ts` pins one particle per held orb to the model's
`attach_orb1`, `attach_orb2` and `attach_orb3`: `createParticle({parent})`
(Modlock sends `SetParent`), then `fireInput(particle.entity(),
'SetParentAttachment', {text: 'attach_orbN'})`. Both are accepted.

- The pin takes effect on the next frame. On its first frame the particle
  reads the model's origin.
- The server never animates the model. Each pin reads a fixed resting point:
  (-19, -33, 100), (30, 0, 100) and (-23, 27, 100) in his frame (x forward, y
  left, z up from his feet, at scale 0.4). Only the game client runs his
  animation and places attached orbs from it, so whether they circle can only
  be checked by eye.
- While the hero runs, the server's position for a pinned child lags the
  parent by about 100 units. This is the server's bookkeeping, not what the
  client draws.
- Orb looks are stock particles that already have the colour. A `modlock
  kv3` scan of each one showed it reads no control point beyond 0, and none
  of them reads a tint, so `color` would do nothing on them.
- `/invoker orbs orbit` moves them in script instead (`WorldObject.move` each
  frame). The code switches to that by itself if the pins land on his feet.

## Effect sizes (control points)

Most Deadlock area effects draw at almost nothing unless the caller sets
their size. An ability sets it in code, so a borrowed particle needs it set
explicitly: `sized(radius)` in `core/effects.ts` sets control point 1 to
(radius, 0, 0). Findings come from walking each particle's children with
`modlock kv3` and listing every `PF_TYPE_CONTROL_POINT_COMPONENT` read:

- **CP1.x = radius in units.** `pocket_satchel_ring_telegraph`,
  `kelvin_ice_grenade_explode_v2`, `kali_tornado_blade`,
  `architect_emp_aura_aoe`, `pocket_satchel_detonation`,
  `engineer_barrage_explode`, `inferno_afterburn_explode`,
  `inferno_incendiary_ground_fire` and `inferno_napalm_explode`.
- **CP2.x = radius.** `gigawatt_storm_cloud_ground_bolt_endcap`.
- **CP2 = (length, half-width).** `priest_cone_aoe`, which scales its cone
  model by it.
- **No size control point.** `heavy_barrage_explode`, `haze_invis_smoke_bomb`,
  `pocket_damage_buff`, `koth_meteor_head` (a sky flash, not a rolling
  meteor) and `inferno_napalm_debuff`.

## Hiding the stock hero

Alpha 0 (`m_nRenderMode` 1 + `m_clrRender`) left Seven visible in game. It's
the method Modlock uses for see-through ghosts, not invisible ones. Modlock's
parked heroes use `MODIFIER_STATE_DO_NOT_DRAW_MODEL`, so `core/look.ts` now
holds that by default and keeps the alpha write too. If hiding the hero ever
hides its parented children, `/look parent` switches the model to being moved
every frame.

## Camera

The mod's view sits further back and higher than Deadlock's (`core/camera.ts`,
2026-12-01): +140 distance, +55 height by default, `/cam <back> <up>`, `/cam
reset`, `/cam off`. It's a relative `curve.hold` looped by `playCamera` under
the context `dota-view`, put on again for a new pawn or after a respawn.
Each apply runs `clearCamera('dota-view')` first, because a hot reload loses
the handle but the client keeps the queued operations. The values were
picked without seeing Deadlock's own distance; the user tunes them with /cam.

`/cam center` and `/cam narrow` toggle (and survive `/cam <back> <up>`;
`/cam reset` clears them). Center holds `horizontalOffset` at 0 absolutely, in
a second `playCamera` under the same context: `relative` is one flag per call,
and different params in one context don't queue behind each other. Narrow is
a relative `fieldOfView` of -20 (Deadlock's default is 90 unless the player
changed `citadel_camera_fov`).

Deadlock's view always looks along the player's aim (Modlock's camera guide).
`playCamera` moves only distance, fieldOfView, target and the vertical and
horizontal offsets, and turning the view means turning the aim. Holding Item 3
(C) calls `Look.lookAround`, which unparents the model and holds its facing,
so the camera can swing around Invoker. While you walk he faces the way he's
going.

## Model sizes (from kv3 bounds)

- `invoker_ice_spike.vmdl`: 170 wide, 337 tall. Ice Wall uses about 0.2 scale.
- `models/rocks/boulder_03`: about 105 × 117 × 139, with the origin 49 units
  above its base. Chaos Meteor uses 0.75.

## Ability icons

HUD slots draw each spell's Dota icon: `icon: dotaIcon('<ability>')` on the
spell (`hud/icons.ts`).

- **Web URLs break the whole HUD.** Modlock's host only accepts image paths
  under `file://{images}/` or `s2r://panorama/images/` (`IsContentImage`,
  `src/wasm/ui.cc`). Any other `src` makes it refuse the entire UI update,
  logging `node N: images come from the game's content` every frame. The last
  HUD that did draw stays frozen on screen. On 2026-11-28 the CDN URLs did
  this: every hero showed Invoker's stale layout and the orbs vanished. It
  doesn't throw, so spells keep working under the frozen HUD.
- **The mod's build refuses raw PNGs** in `content/` ("a source the game cannot
  load"). A failing build also stops hot reloads, so never leave one there.
- **What works: `scripts/icons.mjs`.** For every `dotaIcon('x')` under
  `heroes/`:
  1. Download the CDN PNG into `~/modlock-tools/content/citadel_addons/invoker/panorama/images/`.
  2. Write a `.vtex` beside it (RGBA8888, srgb, no mips).
  3. Compile it with the Modlock Tools resourcecompiler.
  4. Copy `dota_x_png.vtex_c` into `content/images/`.

  The script also writes `hud/icons.gen.ts`, and `dotaIcon()` returns undefined
  for an icon not in it, so the slot shows the spell's name instead of a
  broken path. The HUD path is `file://{images}/{addon}/dota_x.png`, which the
  game reads as `panorama/images/<addon>/dota_x_png.vtex_c`.
- **`{addon}` needs a layout in the mod (`content/layout/addon.xml`).**
  The client fills `{addon}` from the addon name each screen tree carries.
  Modlock v0.1.116's session (`session/interface.go`, `ContentAddons`) names it
  only for mods whose build has `panorama/layout/<addon>/`. With no layout,
  the client's `imagePath` (`panorama/src/draw.ts`) turns every `{addon}`
  image into an empty path, so the icon slots showed only the spell name.
  No error is logged anywhere. `content/layout/addon.xml` is an empty layout,
  never drawn, that is there only so the addon gets named. Don't delete it.
- **When it runs.** `assets/build.ps1` and `scripts/new-hero.mjs` run it.
  New icons show after `modlock dev` restarts.
- **Keep them local.** These are Valve's images: `.gitignore` has
  `/content/images/dota_*`, and they are never published.
- **Checking a compiled icon:** `modlock texture <file>.vtex_c -o x.png`
  decodes it back.
- **Icon names** come from
  `https://www.dota2.com/datafeed/abilitylist?language=english` (`name_loc`
  gives `name`). Invoker's orbs are `invoker_quas`, `invoker_wex` and
  `invoker_exort`.

## Picked hero across reloads

A hot reload starts the mod fresh, and every seat used to come back as
Invoker even when the player model was another hero's. `switchHero` now saves
the hero's id with `player.handoff(id)`, and the seat is created from
`player.handedOff()`.

## Picking a model's default sequences (scripts/catalog.mjs)

Dota heroes carry their cosmetic sets' animations alongside the plain ones
under the same activity:
- Pudge has `hh_`, `trapper_`, `ftp_dendi_`, `ti7_immortal` and `whalehook`.
- Crystal Maiden has `ward_`, `wardstaff`, `screeauk` and `dplus`, plus
  `_agg` for aggressive.

`pick` scores each name by how many variant marks it carries and takes the
plainest one, then visible before hidden, then the shortest name.
`prepare_hero.py` also keeps variant models out of the merged body: arcana,
persona, refit, immortal, deathsim and pedestal models become props. A part
may carry an animation or two of its own when it rides only the base's bones,
like Pudge's cleaver throw.

## Borrowed effects

Invoker's spells used to be all Deadlock particles (`FX` in
`heroes/invoker/fx.ts`, checked against the game's pak list). They are now
only the stand-ins for when a Dota particle didn't compile ("Invoker's Dota
effects" below). Ice Wall uses Dota's
`invoker_ice_spike.vmdl`, compiled along with the hero.

## Run tilt (fixed)

Invoker leaned right while running. Dota adds `AnimAddLayer` layers named
`turns` to the run cycles: a `1DBlend` over the `turn` pose parameter. A prop
never sets pose parameters, so `turn` rests at its minimum, which is a full
lean. `assets/prepare_hero.py` strips every `AnimAddLayer` whose blend a pose
parameter drives, including Brewmaster's `idle_to_run_pose`. Puck's `wings`
layer isn't pose-driven, so it stays.

To check a compiled model, run `modlock kv3 --block ASEQ x.vmdl_c`. The run
sequences' `m_autoLayerArray` should be empty.

The model also turns to face where he runs and turns back to the aim when he
stops. That's `faceRun` in `core/look.ts`: 900°/s, or 2000°/s while casting.
`/look face` toggles it.

## Gliding (fixed 2026-12-01)

Any hero could slide along frozen in a pose until it stopped and ran
again. `look.ts` only sent idle or run when the hero started or stopped
moving; after a cast it trusted the prop to go back to its default loop by
itself. When that didn't happen (a one-shot outlasting its slot, the engine
dropping the return), nothing re-sent the run. Now the look re-asserts idle
or run when a cast's time ends (0.1 s later when moving, 0.5 s later when
standing, so a standing cast can finish) and every 0.5 s after, with
`SetAnimationNoResetLooping`: that leaves a loop already playing alone (no
restart, no hitch) and replaces anything else. Every sequence name the heroes
use exists on their models (checked 2026-12-01), so it wasn't a missing name.
`look.play` resets the playback rate to 1 the frame after a cast starts
(the rate `play` takes is overridden); casts have always played at rate 1.

## Dota model pipeline

`ADDING_A_HERO.md` has the steps. `assets/README.md` and
`tools/dota-export/README.md` have the details. What was learned:

- **Materials.** Source 2 Viewer's export keeps Dota's `hero.vfx` materials,
  a shader Deadlock lacks. `tools/dota-export` rebuilds each material for
  `pbr.vfx` from the pak, with a channel mapping measured against Invoker's
  hand-converted materials. Self-illum and rim switch on only when at least
  0.5% of their mask is lit. With "any lit pixel" as the rule, Invoker's hair
  glowed.
- **Folders.** Exports go in `content/`, not `game/`. The compiler writes to
  `game/`.
- **Bones.** Bone names differ in case between parts (`bicep_l` vs `bicep_L`),
  so match them case-insensitively. Items add their own cloth or chain bones
  (the cape, Brewmaster's flail), and those merge fine.
- **Hidden sequences.** Brewmaster's real run is the hidden `Run_anim`.
  Hidden sequences still play by name, so the catalogue lists them, after
  the visible ones.
- **Catalogue.** `core/models.gen.ts` holds only names and paths, so it can be
  committed. The `.prepared.json` files stay with the assets.

## Dota particles (scripts/particles.mjs, core/dotafx.ts)

Dota's own spell and attack particles compile and run in Deadlock. The
pipeline:

- `node scripts/particles.mjs --code` exports every `dotaFx('particles/...')`
  path named under `heroes/` and `core/`, with everything it references, via
  `tools/dota-export export`. It compiles them into the addon and writes
  `core/particles.gen.ts` (`compiledParticles`).
- **Behaviour version.** Deadlock's resourcecompiler refuses
  `m_nBehaviorVersion` below 5. Dota files have 4, or no line at all, which
  means 0. The script raises both to 5, and they then compile and play.
- **Don't shadow Deadlock.** Deadlock already ships most of
  `materials/particle/*`. The exporter skips anything in Deadlock's pak
  (`deadlock x` in its output). Exporting them again overwrote Deadlock's own
  textures.
- **`MISSING ... the decompiler gave nothing`** marks pre-baked
  `_color_tga_<hash>.vtex` textures, which can't be exported. Those particles
  still compile, but the sprite using that texture draws blank. Most
  particles stay readable.
- **`dotaFx(path, fallback)`** declares the Dota path when it compiled, else
  the Deadlock fallback. A missing export never breaks a spell, it just looks
  Deadlock-y.
- **Control points.** `node scripts/cpinfo.mjs <vpcf>` lists which CP each
  operator reads, through the children. `play(fx, at, { points, follow,
  parent })` puts CP0 at `at`, fixed points on markers, and `follow` anchors
  a CP to an entity. Patterns:
  - **Radius in CP1.x.** Thunder Clap, Waning Rift, Rot, Cinder Brew pool,
    Freezing Field snow.
  - **Target position in CP1.** Teleport end, Cinder Brew throw, Force of
    Nature, Freezing Field explosion.
  - **Crystal Nova's CP1** is (radius, 2, radius).
  - **Follow a unit:** `follow: { 1: entity }`. Frostbite's beam, Wrath's
    impact, Dream Coil's tether (CP1 and CP2).
- **Projectiles steer themselves.** Dota attack and orb particles attract to
  CP1, or CP4 for Furion and Puck, at the speed in CP2.x. To fly one,
  `core/projectile.ts` (`steer`) moves an invisible marker ahead of the shot
  and anchors CP1 and CP4 to it. The impact is the particle's end-cap child,
  which plays when the particle is removed.
- **New particles need a `modlock dev` restart** (precache) and the mount
  (`.\play.ps1` does both).
- **Black geometry = a material that didn't compile.** Dota's ground rings
  use `projected_dota.vfx`, which Deadlock lacks. `particles.mjs` rewrites
  them for `projected_decals.vfx`:
  - Additive rings become self-illum glow with albedo opacity 0.
  - The source keys are `TextureColor` → `g_tColor` and
    `TextureSelfIllumMask` → `g_tSelfIllum`. Floats must be written with a
    decimal point (`"0.000"`) or they compile as unknown ints.
  - Pre-baked textures that won't decompile are decoded from the compiled
    texture (`dota-export png`).
- **The red ERROR model = a model a particle draws that isn't compiled.**
  Examples: Pudge's hook `righthook`, and Teleportation's trees and
  `furion_growth`. `particles.mjs` finds every `models/...vmdl` in the
  exported particles, then exports it, converts its materials (named inside
  the mesh `.dmx`) and compiles it.
- **Never shadow Deadlock.** Compiling pulls in dependencies Deadlock already
  ships (`materials/default/*`). Dota's `models/particle/sphere.vmdl` also
  exists in Deadlock. `particles.mjs` skips Deadlock's models and deletes any
  compiled file whose path Deadlock's pak has (`.cache/deadlock_paths.txt`).
- **Read the client log, not only the server's.**
  `Deadlock/game/citadel/console.log` lists every `Failed loading resource`
  the client hit: missing models and materials show there, not in
  `build/server.log`.
- **Durations and strengths come from CPs too.** `C_OP_StopAfterCPDuration`
  ends the effect after CP.x seconds, so an unset CP kills it at once. The
  meat hook needs CP3.x = its lifetime and CP4.x = 1, which enables the
  chain's operators. `cpinfo.mjs` shows these as `m_flDuration` and
  `m_flOpStrength`.

## Auto attacks (core/attack.ts, heroes/attacks.gen.ts)

Every simple hero gets its Dota attack on the fire button, unless it sets
`attack: null` to keep the stock gun.

- `scripts/attacks.mjs` reads `scripts/npc/heroes/npc_dota_hero_<x>.txt` from
  Dota's pak (`dota-export cat`). It takes AttackCapabilities, damage, BAT,
  attack point, range, ProjectileModel and ProjectileSpeed, writes
  `heroes/attacks.gen.ts` and imports the projectile particles.
  `build.ps1` runs it for each hero it builds.
- **Pace.** Dota's attack rate is far too slow for a shooter.
  - **Interval:** ranged is BAT × 0.25 (Invoker 1.7 → 0.42 s). Melee is
    BAT × 0.36.
  - **Wind-up:** min(0.22 ranged, 0.3 melee; the attack point). The attack
    animation plays at point/windup speed, so the hit lands on the swing.
  - **Damage:** (min+max)/2 + the primary attribute. Universal heroes use
    0.45 × the sum of all three.
  - **Melee:** damage × 1.5, range 190, 60° arc.
  - **Projectiles:** speed is Dota's × 2.9, range 3500.
- **Ranged** shots launch from the model's `attach_attack1/2` (markers parented
  with `SetParentAttachment`), alternating hands like the animation.
- **Melee** hits the crosshair target in reach, else the nearest enemy in the
  arc. It plays `Abrams.Melee.Swing` and `melee_impact_heavy`. Brewmaster and
  Pudge sit on `hero_atlas` (Abrams) for a brawler's body.
- **The stock gun.** While a hero has its own attack, the gun is blocked
  (`blockInput` on the attack button), the ammo HUD is hidden, and the pawn
  is held `MODIFIER_STATE_DISARMED`.
  - Blocking alone wasn't enough: players still saw Seven's bullet. That's
    most likely the client predicting the shot from its own buttons.
  - Disarm is a networked state, so the client can't fire either. It's
    re-applied for each new pawn.
  - Invoker (hand-written, `heroes/invoker/index.tsx`) only blocked the
    button until 2026-12-01: a click still fired Seven's bullet and sound
    (a held button didn't). He now disarms the pawn the same way
    (`applyAttackMode`, `disarm`), and lets go for `/invoker gun`.
- Melee reach is 220, centre to centre, so a mob touching the hero is in
  reach.
- A model may lack `attach_attack2` (Furion). `HandPoints` notices the
  marker never left the model's origin and uses the other hand.

## Hero runtime (heroes/simple.tsx)

Spells get `ctx.hero` (`HeroRuntime`), so Dota kits fit without writing a
whole `HeroInstance`:

- **`state(key, init)`.** Per-hero state that lasts between casts: the orb
  in flight, the treants, Rot on or off.
- **`channel({ id, seconds, anim, tick, end })`.** Holds movement
  (MOVEMENT_INPUT_DISABLED) and the attack. Another key, or death, breaks it,
  and `end(ctx, completed)` says which.
- **Toggles.** Cast flips a state; `note(id, 'ON')` shows as the slot
  subtitle.
- **Passives.** `passive: true`; the key only says so. Hooks do the work.
  `cooldownScale` scales all the hero's cooldowns (Arcane Aura).
- **Recasts.** `recast(ctx)` returning true casts through the cooldown (the
  jaunt to the orb), with `manualCooldown` so the spell starts its own.
- **Hooks.** `modifyAttack` (crits), `attackHit`, `incoming` (shields,
  dodges, Phase Shift), `frame`, `spawned`, `died`, `dispose`.
- **`swapModel(look)` and `setAttackAnims(anims)`** draw the hero as another
  model (Primal Split's Earth spirit). Undefined restores the hero's own.
- **Movement.** `player.teleport(pos, angles)` moves the pawn (Teleportation,
  Waning Rift, Ethereal Jaunt). `player.freeze(true)` blocks input and damage
  (Phase Shift).
- **Status.** `core/status.ts` adds `root` (speed 0 for the mob AI plus
  IMMOBILIZED, with its own end time),
  `silence` and `holdFor` on top of stun, slow, disarm and push.
- **Solid props.** `model({ ..., solid: true })` makes a model collide
  (Sprout's trees, `models/foliage/fir_tree_01.vmdl` at scale 0.36).

## Names that must exist

Wrong names fail silently: no sound, no particle, no error.

- **Sounds:** `node scripts/sounds.mjs` checks every quoted
  `Hero.Thing.Name` in the code against Deadlock's soundevents. With
  arguments it searches them, for example `node scripts/sounds.mjs hook`.
  It found Invoker's Tornado playing `Kali.A1.WhirlingBlade.End`, which
  doesn't exist; Mirage's `Mirage.A1.Tornado.Cast` replaced it.
- **Stock hero ids** for `precacheHeroes` (2026-11): astro atlas baba bebop
  bookworm chessmaster chrono deadpack doorman drifter dynamo familiar fencer
  forge frank ghost gigawatt haze hornet inferno kelvin krill lash magician
  mirage nano necro nurse orion priest punkgoat ratking shiv synth tengu
  unicorn vampirebat viper viscous warden werewolf wraith yamato, each with a
  `hero_` prefix.
  - Code names differ from display names: Pocket is `synth`, Abrams `atlas`,
    Seven `gigawatt`.
  - There is no `hero_pocket` and no `hero_architect`.
  - Borrowed sounds and particles need their hero in `precacheHeroes`.

## Puppets: models on things other than the player's hero

`core/puppet.ts` handles both cases:

- **`Puppet.stand`** places a model that loops its idle. `world/npcs.ts` uses
  it for every registered hero ("Standing NPCs" below).
- **`Puppet.ride`** parents a model to a unit and hides the unit's body
  (`DO_NOT_DRAW_MODEL` plus alpha 0). It switches between idle and run as the
  unit moves, and plays attack and death. Forge Spirits use it through
  `UnitKind.look = dotaPuppet('forge_spirit')`.

If the model can't spawn (not mounted, or not precached), the tinted trooper
shows instead, and the log says why once.

Not yet checked in game: whether a dying trooper's ragdoll briefly shows the
stock body under the spirit's death animation.

On the first spawn of a session, the standees were placed ("placed 2 of 2" in
the log) but were not visible until after a death and respawn. The pawn's
facing, and maybe its position, isn't settled at that first `onSpawn`. They
are now placed once the player has been alive 1.5 s. The group turns to the
first direction where every NPC has floor within 120 units of the player's
height and a clear line of sight from the player's eyes. The log line gives
the spot and the turn used.

## Damage audit (2026-11-27)

`/dmg` tallies every `hurt` by source, and so do the self-test's `[selftest]
dmg` lines. What it found and what was fixed:

- **Chaos Meteor's trail.** The burning trail was only a particle and did no
  damage. The meteor now leaves fire patches that deal 15 every 0.5 s to
  anyone inside (`inAreas`).
- **Chaos Meteor's roll.** It stopped at the first unit, because `ground()`
  found no floor inside the body. It now uses `floorAt`. Self-test after the
  fix: impact 2 hits, roll 8 hits, fire 13 hits.
- **Tornado.** It stopped at the first body for the same reason, and now uses
  `floorAt`.
- **Open: the brute.** `npc_super_neutral` stays at 2200/2200 after spell hits
  in the self-test. It may be immune to `damage()` from a non-hero attacker,
  or its own AI may reset it. Not yet tested in a live game.

## Standing NPCs (world/npcs.ts)

Every registered hero with a catalogue model stands in a fan in front of the
player (`setStandees` from main.ts). They used to be placed only from
`onSpawn`. A hot reload or a fresh mod start removes the mod's objects, so
they stayed missing until the player died and respawned. Now `standeesFrame`
runs every frame and places them whenever none stand and a living player has
settled for 1.5 s. `/npcs` removes them until `/npcs reset`.

**The mid lineup (2026-12-01, `world/lineup.ts`).** The game starts like a
Dota match: the heroes other than Invoker stand at mid in two lines facing
each other (five a side, seven since 2026-12-02 with 140 between them), and the player starts (and respawns) 300 behind
their own line (`sendToMid`/`midFrame` in main.ts; `/mid` goes there,
`/mid off` spawns in the base). The spawn move is not reliable: one teleport
0.3 s after the spawn left the hero in the base, and so did a check that
stopped once the hero had reached mid; `/mid` typed later always worked. So
for 10 s after a spawn the hero is teleported again whenever it is more than
3000 from the start (in the base). It starts from onSpawn and from the first
frame alive after joining or dying (not after a hot reload, which makes a new
seat with the hero alive). Each spawn logs one `[mid] ... spawn: N
teleports, hero at (...)` line and each teleport a `[mid] teleport` line. Mid lane runs north along x -166; the
map is mirrored across y 0 (the user's base is at y -10000): the floor at
x -506 is z 384 on both sides. Lines stand 1100 from the middle; each spot
is dropped onto the floor (`onFloor`, stepping toward mid if inside
something). The fan is still the fallback for heroes with no lineup spot.

**Taking over a standing hero (2026-12-02, the user's request).** R on a
standing hero says a line (as before); holding R on it for `holdToPlay` (1 s,
world/npcs.ts) makes the player that hero, in its spot and facing its way
(main.ts `holdFrame`/`takeOver`, the HUD prompt fills a bar). The hero the
player was playing goes back to its own spot. Every hero stands now, Invoker
included (he has a Radiant spot in `ours`); `setPlayedHeroes` (main.ts, each
frame, from the seats' heroes) keeps the hero a player is playing out of
the lineup, so `/hero`, a showcase or a reload never leave a duplicate
either. The move: a hero on the same stock base is teleported at once; a
different base respawns the player in the base (`selectHero`), and the
spawn's move to mid goes to `seat.arrival` (the taken spot) instead of the
start, once. Not yet tried in game.

## Dota voice lines (scripts/voice.mjs)

Aim at a standing NPC up close and press R and it says one of its Dota spawn
lines; Puck opens with "What is this, a game of some sort?".
`node scripts/voice.mjs [hero...]` does it all, then mount (`.\play.ps1`) and
restart the game. Sound events load at start.

- **The line.** The captions are UTF-8 in Dota's pak, at
  `resource/subtitles/subtitles_<vo>_english.txt`. Each key is `<vo>_<file>`,
  for example `puck_puck_spawn_05`, which is
  `sounds/vo/puck/puck_spawn_05.vsnd_c`. `<vo>` is the hero id, except
  `crystalmaiden`.
- **The audio: Deadlock plays only MP3 at 44.1 kHz** (MPEG-1). Every sound
  it ships is that kind, and anything else plays as **clicks**, even from a
  2D event on the player. `/voicetest` showed it: Deadlock's own line played
  from the NPC, ours clicked on every base. Here is how ours got there:
  - Dota's `.vsnd_c` is an older layout (REDI/DATA), and the MP3 inside is
    MPEG-2 at 22.05 kHz. The compiler passes an MP3 through as it is, so
    that clicked.
  - A WAV source compiles to PCM16, which clicked too. The compiler can
    encode MP3 when `sounds/encoding.txt` asks for it with
    `{ compress = { format = "mp3" bitrate = 128 } }`, but it needs
    `lame_enc.dll`, which modlock-tools lacks: `FATAL ERROR ... unable to
    load 'lame_enc.dll'`, and it falls back to PCM16. Don't leave an
    encoding.txt in content.
  - So `dota-export sound` does it all:
    - decodes with NAudio (Windows' ACM codec; NLayer stopped after about
      40% of an MPEG-2 file);
    - resamples to 44.1 kHz;
    - encodes MP3 at 128 kbps with Windows' Media Foundation encoder;
    - strips the ID3 tag it writes.
  - The compiler passes the result through.
  - Check a result with `modlock kv3 --block CTRL x.vsnd_c`: it should read
    `m_nFormat` "MP3" and `m_nRate` 44100. The first audio bytes, at the
    header's size (the file's first 4 bytes), are `fffb`.
- **Loose sounds clicked even as 44.1 kHz MP3**, with no client error.
  Deadlock streams sounds from archives, and Modlock's own dev mount is a
  folder holding `pak01_dir.vpk`. So `mount.mjs` packs `sounds/` and
  `soundevents/` into `invoker_local/pak01_dir.vpk` (`modlock vpk pack`),
  and models and the rest stay loose. That fixed it: the lines play in
  game (2026-11-28).
- **The event.** `Dota.VO.<hero>.<file>` on `Base.Hero.VO` with
  `volume = 5`.
  - Hero voice is how Deadlock's heroes talk: type `citadel_dialog`, +2 dB,
    flat to 90% of 2500 units.
  - `Base.World.VO.Emitter.3d` was too quiet even at high volume: it's in
    the World mix at -6 dB and fades linearly from 5 to 1000 units.
  - `/voicetest` (near an NPC) plays four versions 4 s apart:
    1. an Abrams line (`atlas_...` is Abrams);
    2. ours (hero voice);
    3. ours as world voice;
    4. ours 2D on the player.
- **Loudness.** `dota-export sound` normalizes each line to -15 dBFS speech
  RMS, with a soft limit above -3 dBFS. Dota's lines sat 2-5 dB under
  Deadlock's, which are about -16 dBFS. Check with
  `dota-export decode x.mp3 out.wav`.
- **The click before each line was chat.** Deadlock clicks for every chat
  line. The caption, the aim hint and `/voicetest`'s labels all went to
  chat, so a click came before every line, Deadlock's own included, and at
  random while aiming.
  - Now `npcHud` gives the HUD (`Screen`) a prompt under the crosshair while
    you aim at an NPC up close (`[R] Talk to X`) and a subtitle line for 4 s.
  - Nothing NPC-related uses `player.chat`. Command replies still do, so
    they still click.
  - Each file also starts with one silent MP3 frame, as Deadlock's do (a
    Xing/LAME info frame). That one is harmless.
- **Only the hero's own voice.** The caption files hold cosmetic voices with
  the same pattern; Kid Invoker (`kidvoker_spawn_*`) has more lines than
  Invoker. voice.mjs keeps the prefix that starts the voice name (`invo`,
  `pud`), else the most common one.
- **The manifests.** Deadlock loads event files only through
  `soundevents/soundevents_manifest.vrman` (which lists `_citadel` and
  `_core`).
  - We compile a copy with our `soundevents_manifest_invoker.vrman` added.
    The mount comes before `citadel` in gameinfo.gi, so ours wins.
  - It is the one deliberate shadow of a Deadlock file: the sweep in
    particles.mjs exempts it. Rerun voice.mjs after a Deadlock update in case
    Valve changed the list.
- **The server can't check names.** `emitSound` returns an ID even for a
  made-up event, so whether the sound plays can only be checked in game,
  by ear.
- **The trigger** (world/npcs.ts `talkTo`):
  - Stand within 400 of an NPC, with the camera ray (`aim()`) passing within
    70 of its middle, and press a `talkKeys` key. Lines don't start over each
    other. The prompt and caption are on the HUD (`npcHud`), never chat.
  - Greeting on approach was dropped. NPCs stand about 200 apart, so walking
    up to one brought its neighbours in range and they took turns.
- **Keys.** A mod sees only the `Buttons` bits: no P (Deadlock's P is
  Pause), and no arbitrary keys.
  - Deadlock's interact key is E. Its action is `citadel_hideout_use`, not
    the use button, and it never arrived in Midtown (confirmed in game).
  - So R (reload) talks. main.ts blocks it, so the hero doesn't try to
    reload, which made a click.
- **sounds.mjs** also knows the mod's own events, from our
  `invoker_dota_vo.vsndevts`.

- **Heroes talk (2026-11-29).** Besides the NPC greetings, voice.mjs now
  builds the lines a played hero says (`voices` in `core/voice.gen.ts`, by
  group), and `core/voice.ts` `speak()` plays them: a greeting at the first
  spawn, a respawn line after, the death line, a kill line now and then,
  and the ability's call-out on about half the casts ("Sun strike!",
  "Exort Trionis!"). One line at a time per hero (3 s gap). Up to 5 lines a
  group (each is a compiler run), and a rerun keeps what was converted.
  - Dota's groups are `<prefix>_<group>_NN`: `ability_<name>`, `cast`,
    `kill`, `death`, `respawn`. Earth Spirit drops the `ability_`
    (`earthspi_bouldersmash_01`); Crystal Maiden has only `cast`; arcana,
    persona and prestige voices (`arc_`, `pug_`, `pres_t1_`, `wolf_`) are
    skipped. `abilityGroup()` matches spell ids to groups loosely, with a
    `renamed` table for the old names (Force of Nature, Drunken Haze,
    Devour), and falls back to `cast`.
  - Not yet heard in game (as of 2026-11-29): hero voice is
    `Base.Hero.VO`, so it may duck other sounds the way Deadlock's hero
    lines do.

## dotaLook declares its model (precache)

A look made in the middle of a cast (`swapModel(dotaLook('x'))`) used to name
a model that was never precached. The self-test server crashed with
`SetModel to nonresident asset ...brewmaster_earthspirit.vmdl` on Primal
Split. `dotaLook` now calls `declare()` like `dotaPuppet`, and every look is
made at module load.

## Earth Spirit (2026-11-28)

- **A fifth spell goes on Item 4 (V).** `simpleHero` takes up to 5 spells:
  Ability 1-4, then `Buttons.item4`, labelled V (Deadlock's default; Item 1-3
  are Invoker's orbs and the camera key). Stone Remnant uses it, since the
  rest of the kit needs remnants.
- **Remnants** (`heroes/earth_spirit/remnants.ts`) are `stonesummon` puppets.
  `slide` moves one along the ground, stopping at walls (a trace at knee
  height). `moving` keeps two spells from grabbing the same stone. Dota's
  `espirit_stoneremnant.vpcf` draws the same `stonesummon.vmdl`, which the
  hero build compiles at that path.
- **Rolling the player:** use `player.move(pos, eyeAngles, velocity)` each
  tick in a channel with `still: false`, and end it with `stopChannel(true)`
  on a hit, a wall or full distance. Unlike `teleport`, `move` keeps the
  model drawn and leaves the camera alone.
- **Grip hits at the start too.** The self-test bot's crosshair is on the
  brute 130 away, so its remnant lands next to Earth Spirit, already
  "arrived". Hits are now checked before arrival, so enemies touching the
  stone when the pull starts are hit.
- **The self-test casts a fifth spell first** (and again before spell 3),
  for heroes that have one.

## Exported files can share a name (Earth Spirit's missing head)

- Source 2 Viewer's export names a part's sub-files `<model>_<name>.dmx`.
  Earth Spirit's head has a mesh and an idle animation both called
  `earth_spirit_head`. They got the same file, and the animation (facial flex
  curves, no geometry) was written last. The merged model compiled with a
  head with nothing in it: the hat floated over an empty neck. Nothing warns.
- `tools/dota-export` `export-model` now writes meshes first. A later file
  with the same name gets `_2` and the `.vmdl`'s `source_filename` follows.
  Sub-file names come without their folder, so match on the file name.
- **Checking for it:** a mesh `.dmx` contains `DmeVertexData`, and an
  animation `.dmx` doesn't. A part whose `RenderMeshFile` has no vertex data is
  this bug. Earth Spirit was the only hero hit (scanned 2026-11-28).
- A hero exported before the fix needs `assets/build.ps1 <hero> -Export`.

## Particles a model's animations spawn

- Dota animations carry `AE_CL_CREATE_PARTICLE_EFFECT(_CFG)` events, which
  the client fires from the model: Earth Spirit's attacks spawn
  `es_attack_blur1-3`, Puck's spawn `puck_base_attack_warmup`. A particle
  that doesn't exist draws as a spray of red error X's. Earth Spirit's auto
  attack did this.
- `scripts/particles.mjs --code` now also collects the `resource:"particles/..."`
  in every `*_full.vmdl`. It leaves out `particles/econ/`: cosmetic taunts and
  deaths the mod never plays, which draw whole other heroes (Earth Spirit's
  TI9 taunt brought Juggernaut, Sven, Zeus...).
- **The model scan ignores `m_previewModel`.** It's the particle editor's
  preview (Dota's `dust_impact` previews Juggernaut dying), and the game never
  loads it. Matching it exported and compiled hero models nothing uses.
- Rebuilding a hero model with new animation events: rerun
  `particles.mjs --code`, then mount.
- **Cosmetic events are stripped from the models** (2026-12-01).
  Juggernaut's attacks also fire `jugg_ti8_sword/juggernaut_ti8_sword_attack_a/b`.
  Dota only shows those while that sword is equipped, but a prop fires every
  event, and the econ particles aren't imported, so his normal attacks drew
  red X's. `prepare_hero.py` (`strip_econ_events`, part of `clean_model`) now
  drops every `AnimEvent` naming `particles/econ/` from each model it writes.
  Eleven models had them: Juggernaut 13 (arcana 155), Sniper 10, AA 9, CM 4,
  Tiny 2-4, Earth Spirit 1. The hero's own events (`jugg_attack_blur`,
  `dust_impact`) stay.

## Never clean the addon by modification time

- On 2026-11-28 I deleted "everything a run created after 22:15" from
  `~/modlock-tools/{content,game}`. The resource compiler rewrites the
  materials a model shares with other models when it compiles any of them.
  So hero materials (`furion_color`, `puck_base_color`, `sniper_body_color`,
  `crystal_maiden`, `earth_spirit_base_color`) had new timestamps and were
  deleted too. Their heroes drew with red error polygons. The fix was
  `assets/build.ps1 <heroes> -NoMount -NoScaffold -ForceMaterials`.
- Delete by path (the folders a run added), never by mtime. Afterwards,
  compare `.vmat` against `.vmat_c` counts per hero under
  `materials/models/heroes/`.

## Models a hot reload adds (core/resident.ts)

- A model drawn without being precached when the world loaded makes the
  server assert "Serialized nonresident asset" on every update. The player's
  network queue then overflows and their game drops. A hero scaffold that
  hot-reloaded into a live game did this on 2026-11-28.
- `precache()` from a reload only readies the world after the next map
  change. So `core/resident.ts` records the precached models at start and keeps
  them across reloads with the game's `handoff()`. A reload runs `onStart`
  again, then `onWorld` for the world that's already up. `createModel` in
  `core/puppet.ts`, `core/look.ts` and `effects.model()` refuses any other
  model and logs `[resident]`; the hero stays the base hero.

## Tiny and Juggernaut (2026-11-28)

- **Tiny is `heroes/tiny` on model `tiny_04`.** He's fully grown, since every
  hero uses its abilities' top values and Grow's last level is `tiny_04`.
  Dota's model folders are per size (`tiny_01`..`tiny_04`). The `tiny` alias
  in `build.ps1` is `tiny_04`. `new-hero.mjs` skips a model a hero already
  plays, so building a size doesn't scaffold a second Tiny.
- **`build.ps1 -NoScaffold`** builds models only (variants, other sizes).
- **Self-animating body parts merge.** Tiny's head carries its own run and
  idle animations on the body's skeleton. `prepare_hero.py` merges a part
  named `<base>_*` that adds at most two bones of its own, however many
  animations it has. Before this, `tiny_04_head` compiled as a separate
  unit and Tiny was headless.
- **Borrowed parts (`BORROWED` in `prepare_hero.py`).** Dota attaches some
  parts to whichever model is in play. `tiny_04_tree` is `tiny_04` plus
  `tiny_01/tiny_01_tree`; Tiny's skeletons all carry the tree's bones. Tree
  Grab swaps to it with `swapModel`, and to the `_tree` sequences.
- **A particle texture Dota lacks:** `tiny_tree_proj_trail_mud` names
  `particle_pebble_1.vtex`, which isn't in Dota's pak, so it would draw as
  error sprites. The child is switched off with `m_bDisableChild = true` in
  `tiny_tree_proj.vpcf` and `tiny_tree_linear_proj.vpcf` (exported source).
  A `--force` re-export undoes that.
- **Juggernaut:** Blade Fury is a timed state, not a channel, so he can walk
  and cast. Omnislash is a channel with `incoming -> 0`.
  `bladeDance()` rolls the crit for attacks and Omnislash slashes.
- **Blade Fury, 2026-12-01.** `attack_spin_anim` is authored looping, but
  `look.play` sends `SetAnimationNotLooping`, which forces one cycle: the spin
  showed for about a second and then the run took over. `look.hold(seq, s)`
  loops a sequence for a time (`SetAnimationLooping`) and channels use it
  too. Dota rules now (`npc_dota_hero_juggernaut.txt`): the ticks can't crit
  (`can_crit` 0); attacking while spinning is the Aghanim's Scepter version
  (`scepter_attack_damage_pct` 75). He attacks with the model's own
  `bladefury_attack_01/02` (full, non-delta one-shots) via
  `setAttackAnims`, and Blade Fury's frame holds the spin again whenever
  `look.castEnds` has passed. `Hero_Juggernaut.BladeFuryStart` is a 1.17 s
  loop file, kept going with `repeatSound`.
- **The self-test heals the bot at each hero.** Each turn adds a brute, and
  with ten heroes the bot died during Tiny's turn. With 15 the 11 brutes
  left over killed it anyway (2026-12-02), so each turn now also removes all
  but the last four turns' brutes.

## Standing NPCs need the catalogue model, not the hero id

- `main.ts` used to pass each hero's id as its model name. Tiny (id `tiny`,
  model `tiny_04`) was filtered out silently, and the log still said "placed
  9 of 9". It now looks the model up by the look's resource path, and logs
  `[npcs] <name> has no catalogue model` if one is missing.
- The fan keeps 160 units between heroes and moves further out as the roster
  grows (`world/npcs.ts`, `gap`), instead of squeezing a fixed 520 radius.
  With 11 heroes it stands about 700 away.

## Ancient Apparition (2026-11-28)

- **The Ice Blast tracer flew invisibly** (fixed 2026-12-01). Dota's
  `ice_blast_initial` and `ice_blast_final` fly themselves like Tornado
  (`C_INIT_VelocityFromCP` on CP1), and `C_OP_SetControlPointsToParticle`
  writes the flying particle's position into CP3, which the sphere, glow and
  grid children lock to. The code also passed CP3 (a marker at the hand)
  and moved CP0 each frame, so the visible parts stayed at the start. Now:
  CP1 velocity once (plus CP5.x = flight time for the ball), never moved.
  General rule: **never set a control point that the particle itself writes**
  (`cpinfo.mjs` shows it under `C_OP_SetControlPointsToParticle`).
- Dota numbers: the burst starts at 300 and grows 50/s to 1000, so the
  tracer flies up to 14 s before releasing itself.
- **Chilling Touch throws its own projectile** through the attack's
  per-throw hook (`AttackSpec.shot`, `SimpleSpell.attackShot`): the throw
  gets `chilling_touch_projectile` (it steers like the base attack, CP1/CP2,
  and its `_hit` child is an end cap) and carries the bonus. Bonuses decided
  at hit time could go to an earlier plain throw landing first.
- New Dota sounds: `ChillingTouch.Cast`, `ColdFeetTick` (each damage tick),
  `IceVortex.lp` (6.36 s, `repeatSound` on a marker at the vortex).

- On `hero_gigawatt`, with a ranged Dota attack. `iceAmp()` in
  `ice_vortex.ts` is the vortex's +20% damage, which his other spells
  multiply by.
- Chilling Touch is Dota's autocast: an attack takes it when it's off
  cooldown. The key toggles it (`recast: () => true`, `manualCooldown`).
- Ice Blast's tracer is a recast. Its release flies the ball and grows the
  burst with flight time. Frostbite shatters below 14% via
  `unitOf(e).npc.read()` health, which works on mobs only.
- The self-test presses some keys a second time (`recasts` in
  `test/selftest.ts`: Ice Blast's release, Tree Throw), each after its own
  delay. Released at 0.5 s, the tracer was 750 out and the burst missed every
  brute (only the path's Frostbite showed), so Ice Blast goes at 0.2 s.
- **Slows and roots keep their own durations** (2026-11-29). `core/status.ts`
  used to keep one factor and one end time: a root, or a short strong slow,
  on a mob already under a longer slow lasted the whole longer slow. Each
  slow now has its own end, the strongest running one applies, and a root
  has its own `rootUntil`.

## Releases (release/, scripts/release.mjs)

**Since 2026-12-07** `node scripts/release.mjs [windows|linux]` builds both
downloads (`release.ps1` wraps it): `dist/InvokerDeadlock-<v>-windows.zip`
(bsdtar off Windows) and `-linux.tar.gz` (a tarball keeps the launchers
executable). The bullets below describe the Windows one, which still works
the same way. What changed and what Linux has:

- **The old release.ps1 missed `bots/` and `cinema/`** (main.ts imports both,
  and voice.mjs reads `cinema/lines.json`), so a release made after they
  were added couldn't `modlock build`. release.mjs copies them, and `items/`.
- **Linux:** `release/setup.sh` follows setup.ps1 step by step: Steam's
  libraries from `libraryfolders.vdf`, `xdg-open steam://install/<id>` when a
  game is missing, modlock from `install.sh` with `MODLOCK_VERSION`, Modlock
  Tools from its `install.sh`, the system `python3` (3.10+) or uv's 3.14,
  Node 22+ from the system or a checksummed Node 24 in `mod/.setup/node`. It
  also needs ffmpeg (the sounds) and Proton: `locateProton()` in
  platform.mjs checks without setting anything up, and setup opens Proton
  Experimental's page (app 1493710) when it's missing.
- **The launchers** (`release/linux/*.sh`, at the top of the tarball) call
  `mod/release/launch.sh <mode>`. Double-clicked, a script has no terminal,
  so launch.sh opens one (konsole, gnome-terminal, ... xterm) and waits for
  Enter at the end, like the .cmd files' `pause`. It only does so with a
  `DISPLAY` or `WAYLAND_DISPLAY`: without one, konsole aborted (exit 134).
- **Checked 2026-12-07** with stand-ins (fake modlock, one fake model, a fake
  home with a fake Steam): both archives build, the Valve-file check passes,
  the Linux exporter (self-contained, 95 MB) converts a Dota voice line with
  no .NET installed, and `setup.sh build` and `remove-from-deadlock.sh` run
  through. Not yet run for real: the first install and build on a fresh
  machine, and `modlock play`/`join` on Linux.


- `.\scripts\release.ps1` writes `dist\InvokerDeadlock-<mod.json version>.zip`:
  the code, build scripts, `release\` (setup.ps1, four .cmd launchers,
  README.txt) and `dota-export.exe` published self-contained (94 MB, so no
  .NET is needed). It refuses to zip any file that isn't code or text: no
  Valve file ships. Players build them from their own Dota 2.
- `release\setup.ps1` on the player's PC:
  - finds Deadlock (1422450) and Dota 2 (570) in Steam's library folders, or
    opens their Steam install pages;
  - installs the pinned modlock (`release.json`) and Modlock Tools with their
    official installers. Modlock Tools needs a Steam QR sign-in once, for
    depots that aren't installed with the game;
  - gets Python 3.14 from uv (which the Modlock Tools installer brings) and a
    checksummed portable Node 24 inside the mod folder;
  - runs `build.ps1 <release.json models> -NoScaffold -NoMount`, then
    `voice.mjs`, then `modlock build`, then mounts and runs `modlock play`
    (`--host`, or `modlock join CODE`).
- The pipeline takes `MODLOCK_TOOLS_DIR`, `PYTHON`, `DEADLOCK_DIR`,
  `DEADLOCK_VPK` and `DOTA_VPK`. Without them it uses the defaults, as before.
- A fix to an exported Valve file must live in a script, not a hand edit, or
  a fresh build loses it. Tiny's tree trail mud is now disabled by
  `disableChildren` in `particles.mjs`.
- To test a fresh install without touching your own build, make a tools folder
  whose `game\*` and `content\*` are junctions to the real ones, except
  `citadel_addons`, which stays empty. Point `MODLOCK_TOOLS_DIR` at it and run
  `setup.ps1 build`.
- First fresh-install test (2026-11-29): everything built, but `modlock
  build` failed on a missing `brewmaster_earthspirit`. Today's exporter (VRF
  20.1.7467) decompiles that model with an empty AnimationList, though it
  still writes its 14 animation .dmx. With no animations, prepare_hero.py
  merges it into Brewmaster as a body part. The fresh build also has none of
  the `*_vmorf.vtex_c` morph textures (faces) for Brewmaster, Invoker and
  Puck, and the fresh .vmdl drops `morph_weights`. Your copies came from
  older exports (Source 2 Viewer, newer VRF), and Dota hadn't updated since
  (11-26). VRF 21.x probably fixes both, but needs the .NET 11 SDK. The other
  files only your build has are leftovers: part .vmdl_c files from the old
  pipeline, and AA particles compiled by hand that no spell uses.

## Dota sounds (scripts/dotasounds.mjs, core/dotasound.ts)

Spells play Dota's own sounds (2026-11-29, Invoker first). `dotaSound('Hero_X.Y',
'Deadlock.Fallback')` is the Dota event when it compiled, else the Deadlock
one, the way `dotaFx` works for particles.

- **Where Dota keeps them.** Each hero's events are in
  `soundevents/game_sounds_heroes/game_sounds_<hero>.vsndevts_c`: the event
  name, its audio files and a linear volume. `modlock kv3 --archive <dota
  pak>` reads it. `node scripts/dotasounds.mjs --find invoker` lists them.
  Many events borrow another hero's audio (Invoker's attack is Witch
  Doctor's), so the files land under `sounds/dota/<Dota's own path>`.
- **The audio** goes through `dota-export sound`, like the voice lines: 44.1
  kHz MP3, normalized to -15 dBFS RMS. All 38 of Invoker's files converted
  and compiled first time.
- **The events** keep their Dota names, in `soundevents/invoker_dota_sfx.vsndevts`,
  on `Base.Ability.Detached` (or `Base.Ability.Ult.Detached` for the `'ult'`
  kind). Deadlock's plain `Base.Ability` plays the caster's own sounds in
  their head (`play_from_listener_player`); Detached plays them from where
  they are. Volume is dB there: ours is `gain` (3) + 20·log10(Dota's volume).
  Deadlock's own ability events sit at 0 to +3.
- **The manifest.** `soundevents_manifest_invoker.vrman` lists every
  `invoker_dota_*.vsndevts` in the content folder. Both voice.mjs and
  dotasounds.mjs write it that way, so neither drops the other's file.
  voice.mjs also builds the root manifest: on a fresh build it runs first.
- **A sound stops with its entity.** Played on a particle that is removed a
  moment later, it is cut off. `soundAtPoint(point, name)` plays on a carrier
  of its own (an inactive marker particle, removed after 6 s).
- **Loops don't loop.** The compiler passes the MP3 through without Dota's
  loop points, so `Hero_Invoker.Tornado` (5.1 s) and `.ChaosMeteor.Loop` (5.0
  s) play once. Both outlast what they follow. `loopSound(carrier, name)`
  returns the stop; the carrier is a marker the spell moves.
- **Not yet heard in game** (as of 2026-11-29): the server can't check a
  sound. Levels may need tuning by ear: `gain` in `scripts/dotasounds.mjs`.
- `scripts/sounds.mjs` checks Dota names too (it reads every
  `invoker_dota_*.vsndevts`). An empty fallback (`''`) plays nothing.

- **Every hero has its Dota sounds** (2026-11-29): each spell's borrowed
  Deadlock sound is now the fallback of a `dotaSound` call, and
  `attackSounds` in `core/attack.ts` gives each hero its Dota attack
  (PreAttack whoosh and Attack blow for melee, Attack and ProjectileImpact
  for ranged). Some events aren't under `Hero_<id>`: Sniper's
  `Ability.Assassinate`, Tiny's `Ability.Avalanche`/`TossThrow`, Crystal
  Maiden's `hero_Crystal.*` (lower-case h; her file is
  `game_sounds_crystalmaiden`). The script then searches every event file.

## Invoker's Dota effects (2026-11-29)

Every Invoker spell, his attack, his orbs and Invoke now use Dota's own
particles (`DOTA` in `heroes/invoker/fx.ts`, each `dotaOnly(path)`: undefined
when it didn't compile, and the spell then draws its old Deadlock stand-in).
All 30 compiled. How each is driven, from Dota's ability code and the files:

- **Radius in CP1.x:** `sun_strike_team` (the warning), `sun_strike`, `emp`.
- **Particles that fly themselves.** `tornado`, `chaos_meteor` and
  `deafening_blast` are what Dota's linear projectiles draw: CP0 is the
  start and CP1 the **velocity** (`C_INIT_VelocityFromCP`), and
  `C_OP_MovementPlaceOnGround` keeps them on the street. Set CP1 once and
  never move them. The mod runs the same straight path on the server for the
  hits (same speed, `floorAt` for the height) and removes the particle where
  its own run ends.
- **End caps do the finish.** Removing `emp` plays `emp_explode`; removing
  `chaos_meteor` crumbles it; removing the attack orb bursts it.
- **Chaos Meteor.** `chaos_meteor_fly` flies Dota's `models/particle/meteor.vmdl`
  from CP0 to CP1 in CP2.x seconds (`C_OP_StopAfterCPDuration`). The rolling
  `chaos_meteor` brings the landing blast and the fire trail. CP60-62 are
  colours with defaults in the file; CP4 is left unset.
- **Chaos Meteor burns units, not the street.** As in Dota: whatever it
  touches burns 3 s after the last touch (`invoker_chaos_meteor_burn_debuff`
  on the unit). The burning street patches from the damage audit are gone;
  the tally line is `Chaos Meteor burn`.
- **Deafening Blast is a travelling wave** now (1000 units at 1100/s, 175 to
  225 wide), hitting each enemy as it reaches them, not an instant cone.
- **Ice Wall:** `ice_wall` and `ice_wall_b` both run from CP0 to CP1, the
  wall's two ends (`C_INIT_CreateSequentialPath`). `_b` is the spikes, with
  Dota's `models/particle/ice_shards.vmdl`.
- **Cold Snap:** CP0 on the target, CP1 where the hit came from. It plays at
  the cast and at every proc.
- **The orbs** (`quas_orb`, `wex_orb`, `exort_orb`) fly from CP0 to CP1 and
  stay there (`C_OP_ConstrainDistanceToPath`); in Dota CP1 is `attach_orbN`.
  Here an invisible marker is pinned to the attachment and CP1 is anchored to
  it. `/invoker orbs q|w|e` still cycles to the Deadlock looks.
- **The attack** (`base_attack`) attracts to CP1 like the other heroes'
  (`steer` in `core/projectile.ts`).
- **`Marks`** (`core/dotafx.ts`) keeps one particle on each debuffed unit
  until its time runs out: the meteor's burn, Ice Wall's and Ghost Walk's
  frost.
- **Not yet seen in game** (as of 2026-11-29): all of the above compiles and
  the self-test passes, but there is no renderer headless. The likeliest to
  need a fix by eye: the orbs (does CP1 follow the pinned marker?), overhead
  heights (Alacrity's icon at +125, the disarm sign at +110), and whether
  the self-flying particles stay in step with the server's path on slopes.
- **Ice Wall drew red wireframes** (seen in game 2026-11-29). Its body is
  `C_OP_RenderBlobs` (metaballs) with `blob_ice_surface_4.vmat`, on Dota's
  `ice_surface_dota.vfx`, which Deadlock lacks, so the material never
  compiled. `particles.mjs` (`fixIce`) now rewrites it for `pbr.vfx` (the
  shader of Deadlock's own blobs, Infernus's napalm) with Dota's ice colour
  and normal maps decoded to PNG. Any other `*_dota.vfx` shader needs the
  same: `grep -rl '_dota.vfx'` in the content materials lists them (only
  `projected_dota` and this one so far).
- **Ice Wall then drew a smooth blue blob** (user, 2026-12-01). The first
  `fixIce` material was opaque and self-lit (mask 0.35), so the metaballs
  read as one flat pale-blue lump hiding the shards. Dota's
  `ice_surface_dota` is clear ice: refraction (0.47), bump 7.8, an env map
  and specular 32, tint `g_vInteriorLightTint` 0.52 0.71 1. `fixIce` now
  copies Deadlock's own glassy blob, Viscous's
  `materials/particle/blobs/viscous_blob_transluscent.vmat` (pbr,
  `F_TRANSLUCENT`, `F_SELF_ILLUM`, `F_USE_NPR_LIGHTING`, and it even uses
  Dota's `ice_surface_normal`), in ice colours: opacity 0.6, roughness 0.05,
  self-illum 0.2. It recognises its own rewrite (the marker line), so
  re-running `particles.mjs` updates the material. Needs a mount and a
  `modlock dev` restart.
- **Dota materials worth knowing for ice:** `dota-export material
  <path.vmat>` dumps a Dota material's shader and params straight from the
  pak (the content copy may already be rewritten).
- **Models particles draw** came along by themselves (`particles.mjs`):
  `meteor`, `crater`, `ice_shards`, `props_gameplay/alacrity` and `disarm`.
  Pre-baked textures that didn't decompile (`ice_color_psd`, `invoke_color_tga`,
  `ground_scorch_color_psd`, `crater_color_psd`) were decoded from the
  compiled texture instead, as for the ground rings.

## Polish pass 2 (2026-12-01): bugs found, and Dota's numbers

- **Soft removal lets flying particles go wild.** `remove()` stops a
  particle and lets its end cap play out, and the particles already flying
  keep simulating, but the markers that fed its control points go with it.
  Meat Hook's hook particle then shot straight up. `Played.remove(true)`
  fires `DestroyImmediately` first (Dota's `DestroyParticle(fx, true)`), and
  `Played.set(cp, v)` changes a control point later. The hook also switches
  to retracting as Dota does: CP4.x 1 -> 0, CP5.x 0 -> 1.
- **Same file, two events.** Dota's `AttackHookExtend` and
  `AttackHookRetract` are both `hook_throw`; Dota stops the first when the
  hook turns. Playing both whole sounded like the throw happening again. Any
  sound longer than what it belongs to now goes through `loopSound` and is
  stopped (Freezing Field's 12.3 s wind, Frostbite's 5 s, Phase Shift's 4.4 s,
  Teleportation's portal, Illusory Orb's hum, which now rides the orb).
- **Particles that write their own CP3** (`C_OP_SetControlPointsToParticle`)
  must never get CP3 or be moved: Tiny's Tree Throw had Ice Blast's bug. It
  now uses `tiny_tree_proj` (Dota's tracking throw: attracted to CP1 at most
  CP2.x fast), with CP1 on a marker the code moves onto the target.
- **Override materials.** A particle can put its own material on the model
  it draws (`m_hOverrideMaterial`). Meat Shield's `status_shield_fleshheap`
  was on Dota's `global_lit_simple.vfx`, didn't compile, and the shield drew
  without it. `particles.mjs` converts such materials to pbr
  (`buildOverride`). Its compile also pulled `materials/default/*`, which the
  run's shadow check removed again.
- **Borrowed hero textures.** `particles.mjs` skipped every texture under
  `materials/models/heroes/`, leaving them to hero builds. Mirana's
  `javelin_color` (used by Illusory Orb and Ice Blast) belongs to no built
  hero and was never compiled. Now only built heroes' folders are skipped.
- **The client log finds these**: `Deadlock/game/citadel/console.log`, grep
  `Failed loading resource`.
- **Dota's numbers now** (top level, `npc_dota_hero_<x>.txt`): Meat Hook 360
  pure / 1600 speed / 0.3 s cast point / 12 s; Meat Shield blocks 26 a hit
  for 7 s (17 s); Rot 120/s, 32% slow; Dismember 6 bites of 120 + 70% STR in
  2.75 s, pulled in at 75/s; Thunder Clap 320; Cinder Brew 130 + 300 burn,
  950/s barrel; Drunken Brawler 20% x1.8 crit, 30% dodge, Brew Up x2.5 for
  5 s (9 s); Primal Split 24 s (120 s); Crystal Nova 260 (8 s); Frostbite
  300 over 3 s (6 s); Freezing Field 10 s, 250 a blast every 0.1 s (90 s);
  Rolling Boulder 4 s cooldown; Stone Remnant 7 charges / 18 s; Sprout 280
  damage in 275 (8 s) with Dota's oak; Force of Nature 5 treants for 50 s;
  Wrath of Nature 16 x 180 +10% (85 s); Teleportation 20 s; Illusory Orb 280
  at 750/s (9 s); Waning Rift 240 + 3.5 s silence; Dream Coil 325 / 400 +
  2.5 s (70 s); Assassinate 2 s aim, 2500/s (10 s); Shrapnel 75/s, 475, 10 s,
  1.2 s delay, 35 s charges; Headshot +110, knockback 50; Take Aim 3 s and no
  attack speed (Dota's has none; its 65% self-slow needs a player speed API
  Modlock lacks).
- Dota gives Meat Shield no sound; it plays Pudge's Swallow.
- **Invisible but solid props: an empty first body group.** The export
  writes Dota's `tree_oak_01` with its "default" body group as empty, tree,
  inspector, and a prop (or a particle's RenderModels) draws choice 0. Sprout
  made eight invisible, solid trees, so only the particle's runes and leaves
  showed. `particles.mjs` (`showDefaultBody`) now drops that empty choice
  before compiling. `createModel` can't pick a body group; if a model shows
  nothing but blocks you, check its BodyGroupList first.

## Cinema (cinema/, 2026-12-01)

`/cinema [clip] [here] [seconds]` plays a short film; `/cinema off` flies
back. `cinema/index.ts` lists the files; a clip is data (`clip.ts`): a stage,
a cast of Dota puppets on marks, and beats (a shot, a move to it, a hold,
cues: `say`, `gesture`, `card`, `title`).

- **The camera is Modlock's `entityCamera`** (a 6-DOF point_camera): `move`
  every frame, `setFov`, `stop`. It opens `instant` at the player's own view
  (`pawn.cameraPosition` / `cameraAngles`), so starting is one unbroken
  move; the take ends by flying back to that pose before `stop()`. It works
  on a bot too (the headless test opens it).
- **Preroll.** The camera flies to the first shot and waits there (5 s, or
  `/cinema N`) before the clip runs, so recording can start on a steady
  frame (the user's request).
- **Shots blend on an orbit** (`shot.ts` `blend`, path 'orbit'): the eye's
  angle, distance and height around the stage centre each ease, so the
  camera swings round the ring instead of cutting across it.
- **The game HUD goes with `hideHud(player, ['all'])`**; `hideHud(player,
  [])` brings it back, and then each hero hides its own parts again
  (`HeroInstance.refreshHud`). The mod's HUD shows `CinemaScreen`
  (letterbox, name cards, subtitles, title) in place of the hero HUD.
  `hideHud` replaces the whole hidden list, so a hero applying its own
  (first frame of a new instance, or a new pawn: what a showcase makes)
  brought the stock HUD back mid-take; `keepHudHidden` in main.ts hides it
  all again after the hero's frame whenever either changed during a take.
  Overlay elements always exist and only their style changes, so the
  client's transitions animate them.
- **Voice lines are 2D** (`Cinema.<id>` on `Base.VO.2d`): the listener's
  place during a take isn't known, and narration should not fade. They are
  built from `cinema/lines.json` by `scripts/voice.mjs`; `until` cuts a line
  (`dota-export silences <vsnd>` lists its pauses; `sound --until` cuts with
  a 40 ms fade). Juggernaut's is jug_rare_17 ("I'm the Juggernaut, Lich!")
  cut at 1.31 s; Invoker's is invo_rare_04 cut at 8.72 s before his own
  "Carl", followed by invo_spawn_01 "Carl!". Nature's Prophet has no line
  that says "Prophet" or "Furion".
- **The bridge over mid**: a deck about 400 wide runs east-west at y 0,
  arching to z ~654 above mid lane (x -166, lane at z 248). Found with
  `modlock dev --no-game -- survey` (`cinema/stage.ts` `surveyStage`: a grid
  of floors, top and next, around mid).
- **Headless check**: `modlock dev --no-game -- cinematest` plays the first
  clip on a bot (1 s preroll) and logs each beat, then `/cinema off`. Bots
  get no seat, so the main frame loop doesn't run their takes; the test
  drives it with a ticker.
- **Entities only reach the client near the hero, not near the camera.**
  The first `/cinema` after a spawn in the base showed an empty bridge: the
  puppets existed (the log said 5 of 5 cast) but were too far from the hero
  to be sent. A take sets `sv_force_transmit_ents` (every entity is sent)
  and clears it when the last take ends.
- **Hero showcase** (`/cinema <hero>`, `cinema/showcase.ts`, 2026-12-02):
  the camera opens straight on the hero's first shot (a clip whose preroll
  is a `cut` opens there, not at the player's view), the hero stands where
  the player stood, facing their way, and four beats each play a gesture
  and one of the hero's own lines (`voice` cue: the 3D `Dota.VO.*` event
  from the puppet, with a subtitle; `voice.gen.ts` now carries each line's
  length, from its 128 kbps MP3's size). `ends` flies home by itself, on an
  orbit from his face round to behind him. Earth Spirit's is written by
  hand; others are built from the catalogue (spawn, casts, attacks) and
  their spawn, ability, kill and respawn lines.
- **The player becomes the hero during the showcase.** `cinemaHooks(seat,
  def)` switches quietly (no greeting, no banner) as the camera cuts away.
  A different stock hero means a new pawn: `onSpawn` sees `filming` and
  `holdForTake` puts it back on the take's anchor, frozen, its look hidden
  (no mid teleport), and the director reopens the camera on it at the same
  pose (`reopenOnNewHero`, logs `[cinema] new hero pawn`). The look appears
  as the puppet goes, in the same spot. Untested in game when written: a
  bot can't change hero (`selectHero` never succeeds for one), so
  `cinematest` only checks the showcase's timeline (it ends by itself after
  about 22 s).
- A hot reload during a take loses it (the module's state); the camera's
  entity goes with the mod's objects. Type `/cinema` again.
- **Epic battle** (`/cinema epic <hero> <hero> <hero> <hero>`, 2026-12-02,
  `cinema/epic.ts`, `battle.ts`, `moves.ts`). Names may be several words
  ("legion commander"); missing heroes are picked at random; the first two
  are Radiant (left of the first shot), the last two Dire. On the bridge
  (or `here`): the DOTALOCK-style swoop, one portrait per hero with its own
  Dota greeting and name card, a low "Radiant vs Dire" card, then a staged
  2v2: a charge, auto attacks, each hero's two spells traded over-the-
  shoulder, on a crane and in fast low orbits, and the winning side's two
  finishers (a coin toss each take). "<Side> Victory" with their kill
  lines, then the camera flies home by itself.
  - Nothing in the battle is a game unit. `Battle` moves, turns and animates
    the cast's puppets (`Puppet.move` every frame, smooth turning, floor
    snapping on the arch), and keeps `scene.marks` on them so every shot
    follows them. Clips got `act` cues (code on the stage), `frame` and
    `end` hooks, and title cues with their own text (`title: false` hides).
  - Attacks are the hero's own (Dota attack sequences, `dotaAttack`'s
    projectile steered at a marker on the target's chest, CP1 and CP4, at
    Dota's own speed rather than the mod's 2.9x). Melee heroes walk in.
  - `moves.ts` is two spells and a finisher per hero, each the same Dota
    particles, control points and sounds as the real spell, plus reactions:
    a jolt, stun loops (the model's `stun_anim`), lifts (Earth Spike, Toss),
    Lion's frog, Pudge's hook drag, Omnislash's blinks. Voice lines come
    from `abilityGroup` (short ones, at random).
  - A fallen hero plays its death once and is frozen just before it ends
    (`setPlaybackRate(0)`; a one-shot otherwise returns to the idle loop).
    The first cut froze at a flat 2 s, and Lion and Crystal Maiden stood
    back up in the user's take (their deaths are 1.1 s and 1.0 s). Lengths
    now come from Dota's compiled models: `dota-export sequences <vmdl>`
    prints each animation's frames, fps and seconds, and `deathSeconds`
    in battle.ts holds the 15 heroes' (0.87 s Ancient Apparition to 3.7 s
    Tiny).
  - Title cards: the title was sized for DOTALOCK (168 px), so "Radiant
    Victory" wrapped onto two lines, off-centre and over the heroes. Titles
    are one line, sized by length (`titleSize`), over a soft dark band. The
    first fix still sat top-left: `verticalAlign: 'center'` on a
    full-screen panel does nothing (align only places a child in its
    parent, and `textAlign` on a full-width label didn't centre either). The
    block is now placed at `y: '50%'`, lifted by half its height with
    `translate`, and each line is `horizontalAlign: 'center'`.
  - The user prefers the battle filmed from one still, high camera off the
    bridge's side (`field()`), from the versus card to the last finisher;
    only the victory moves. The low versus shot (22 over the deck) sat
    behind the parapet.
  - **Tried the Amber Patron's plaza, then moved back to the bridge**
    (2026-12-02). The plaza (-1280, -6850), picked from the map's entity
    lump, put the heroes inside buildings and a vehicle from the camera's
    view; the user found the bridge better. Lesson: Valve's intro cameras
    frame the Patron, not an empty floor; a stage needs a look in game.
  - **`/cinema 10`**: ten random heroes, five a side (names may be given; the
    rest are random). Lines of five across the deck (75 apart; it's ~400
    wide), the outer ones further back along the bridge, a wider and
    higher still camera, roll-call portraits with shorter lines, each pair
    trading spells, and one finisher per fallen foe. The title subtitle
    shrinks to fit (five names).
  - The camera went under the bridge in the user's first take. The deck
    arches up toward the middle, so the low front-on `hero` shots (20 units
    over a hero's feet, looking uphill) sank into it. The director's
    `clearOfFloor` now traces the floor under every pose's eye (from 100
    over the eye or its target, whichever is higher, so a ceiling doesn't
    count) and lifts it to 28 over the floor, easing back down at 160 u/s.
  - Face heights (`showcase.ts` `faceHeights`) were measured for five
    heroes; the other ten are estimates.
  - `cinematest` now also plays an epic take (it must end by itself) and
    `cinema/rehearsal.ts`: every hero casts its three moves at a Pudge,
    logging `errors N` and whether the finisher felled him.

- **Group photo** (`/cinema photo`, `/photo`, `/group photo`,
  `cinema/photo.ts`, 2026-12-02). The user asked for every hero on the
  bridge facing the camera, some posing, DOTALOCK above, the camera panning
  back and forth. Pyramid rows along the deck (7, 8 and 10 for 25 heroes,
  82 apart, rows 78 apart across it), front row odd so Invoker stands dead
  centre, the rest shortest in front by `faceHeights`; a row whose length
  would line it up with the row in front shifts half a place. One shot
  hangs 800 off the bridge's side, 300 up, swaying 240 each way over 22 s
  (the sway grows in over 6 s so the cut from the preroll doesn't jolt).
  Everyone strikes a victory as the title comes up, then a random hero
  every 1.6-3 s strikes a victory, taunt or loadout. The title is the
  clip's `titlePlace: 'top'`: framed with rules and diamonds, its glow
  swelling every 3.2 s (`Overlay.title.glow`). The placement is on the clip,
  not the cue, so the title's element exists hidden before it fades in.
  Headless-tested (25 of 25 placed); not yet seen in game.
- Modlock v0.1.116 has no nav-mesh or hull trace; cinema spawns, camera sight and puppet walks use line traces in `core/nav.ts` and `cinema/framing.ts` (2026-12-04).

## Map landmarks (dl_midtown entity lump, 2026-12-02)

Read offline from `maps/dl_midtown/entities/default_ents.vents_c` in
`game/citadel/maps/dl_midtown.vpk` (`dota-export export` with `DOTA_VPK`
pointing at that vpk). North is +y (Sapphire), south -y (Amber, the
player's side here).

- Patrons (`npc_boss_tier3`): (1280, 8048, 632) and (-1280, -8034, 632).
- Walkers (`npc_boss_tier2`): (+-1288, +-3472, 376), (-5416, 5024, 432),
  (6444, 4776, 376), (5628, -5060, 400), (-6272, -4736, 384).
- Shrines (`npc_barrack_boss`): Amber at x 480 / -3040, y -6396 / -6756, and
  x -1072 / -1488 at y -5454 (z 641); Sapphire mirrored.
- Team spawns (`info_team_spawn`): around (-1280, -10000, 1231) and
  (1280, 10200, 1218). Capture points `cp_york` (-8832, 0, 288), `cp_park`
  (8832, 0, 256). Mid boss shield at (0, 0, -592).
- Valve's cameras (`point_camera`): `intro_camera_amber_1/2` at x -1280,
  y -6391 / -6841, z 753 / 826, yaw 270 (looking at the Patron);
  `patron_camera_amber` (-1280, -6720, 2048) pitched 24 down; seven
  `screenshot_camera_0N` vistas (e.g. (2897, 409, 405) yaw 231,
  (-2634, -2934, 768) yaw 124).

## Lane creeps at mid (mobs/creeps.ts, 2026-12-02)

Dota's 2021 lane creeps fight under the bridge at mid: a Radiant wave (team
2, the player's) and a Dire wave (team 3), three melee and one ranged each,
as Dota sends them. On by default, `/creeps off|on`.

- **Models.** `creep_2021_radiant` and `creep_2021_dire` are Dota folders
  outside `models/heroes/`: `assets/build.ps1`'s `$otherFolders` maps them to
  `models/creeps/lane_creeps/<name>`, exports and prepares them like a hero
  folder (`prepare_hero.py --content-root`), never scaffolds them as heroes,
  and `scripts/catalog.mjs` scans that folder too. Each compile warns that
  the model "requests" an older creep model (`creep_radiant_melee/...`);
  harmless, the sequences are there. Radiant melee's idle isn't tagged
  ACT_DOTA_IDLE, so its kind sets `idle: 'idle'`.
- **Kinds** (`mobs/kinds.ts`) are hidden troopers with the Dota model riding
  them, plus new `UnitKind` options in `mobs/ai.ts`: `scripted` (the mod
  deals every hit; the body is disarmed so its Deadlock gun never fires),
  `windup`, `projectile` (a steered Dota particle, `ranged_goodguy` /
  `ranged_badguy`, flown by `core/projectile.ts`), `swingSound`/`hitSound`
  (Dota's `Creep_Good_*`/`Creep_Bad_*`), `fightsUnits` (enemy units before
  heroes, and each ally already on a target counts as 80 units further, so
  they spread out), and `immortal` (health put back every frame; health
  20000 so no single hit kills one).
- **dotaFx/dotaSound must be literal calls**: the compile scripts find
  `dotaFx('...')` and `dotaSound('...')` by their text, so a helper taking
  the path as a variable is never compiled.
- **Where.** They walk along x 0, not mid lane's middle (x -166): the bridge's
  footings stand in the lane on the Radiant side (around x -266 and -166,
  y -300..-400), and a creep walking north from x -246 stuck on them.
- **Targets.** Dire creeps are mobs in `core/targeting`, so unit-target
  spells (crosshair or `alongRay`), areas and attacks hit them. The mob
  spawner's own count leaves them out (`hostile()` skips `fightsUnits`).
- **Headless check**: `modlock dev --no-game -- creepstest` adds a bot (they
  wait for a living player) and logs each creep at 12 s and 25 s: place,
  health, `model yes`, hits landed, and whether the player's team can target
  it. The self-test, survey and cinematest turn them off.

## Necrophos, Legion Commander, Bristleback and Lion (2026-12-02)

Built with `assets/build.ps1 necrolyte legion_commander bristleback lion`;
Radiant's line got Legion Commander and Lion, Dire's Necrophos and
Bristleback (`world/lineup.ts`). Mechanics that needed new pieces:

- **Taunt** (`core/status.ts` `taunt`/`tauntedBy`/`endTaunt`): the mob AI's
  `pickTarget` goes for the taunter while it lives. Duel uses it; a hero foe
  is rooted and silenced instead (a player can't be made to attack).
- **Disarm reaches the mob AI**: `disarm` now records `disarmUntil`, and
  `runUnits` skips the attack while `isDisarmed`. Hex uses it.
- **`haste(entity, s)`** gives `modifier_speed_boost` (Press The Attack,
  Warpath, Lion's fist). It is a fixed boost, not Dota's percentages.
- **`cleanse(entity)`** ends the mod's stuns, slows, roots and silences
  (Press The Attack's dispel). Modlock can give modifiers but not take them,
  so a `modifier_citadel_stunned` already given runs out on its own.
- **`lookOnPawn(entity)`** (`core/look.ts`) finds another hero's Dota model,
  so Hex can hide it under the frog. Mobs hide their puppet with
  `setEntityAlpha`; a bare body gets `MODIFIER_STATE_DO_NOT_DRAW_MODEL`.
- **Props the code places get built**: `particles.mjs --code` also builds
  every `declare('models/props_...vmdl')` Deadlock lacks, as it does a
  particle's models (Hex's `models/props_gameplay/frog.vmdl`).
- **`vitals(entity)`, `alliedHeroes(team, at, r)`** (`heroes/common.ts`):
  any unit's health (Reaper's Scythe, Heartstopper's % damage), and allied
  heroes to heal (Death Pulse; `player.heal` only heals players).
- **Attachment markers need a frame.** `HandPoints` made in a cast reads
  nothing that frame, so Lion keeps his (`lionHands`: hand, off hand, mouth)
  and Bristleback his fists (Warpath) in hero state, synced every frame.
- **No mana**: Mana Drain takes a second off Lion's other cooldowns per
  second drained; its slow is Dota's 30% + 15% for an empty target (all
  targets here). Lion's fist keeps his bolt ranged (+40, 25% cleave, haste).
- **Attacks vs spells**: the game can't tell them apart here. Ghost Shroud
  blocks units' hits (all attacks) and takes 20% more from the rest; Moment
  of Courage counts any hit from a foe within 450.
- **Catalogue guesses overridden**: Legion Commander's run (`valor_back_run`
  is a cosmetic's; `legion_commander_run_anim`) via `dotaLook`, which then
  needs `attack: dotaAttack(...)` given explicitly; Lion's attacks
  (`md_attack` is a set's; `attack_anim`, `attack_backhand_anim`).
- **Voice groups** under old names: Death Pulse = `ability_tox`, Ghost
  Shroud = `ability_sadist`, Hex = `ability_voodoo` (`core/voice.ts` renamed).
- **Control points** (cpinfo): necrolyte_pulse_*, bristleback_viscous_nasal_goo
  fly to CP1 at CP2.x; necrolyte_scythe_start CP1 = target;
  legion_commander_odds CP4 = radius, CP5.x = arrows; courage_hit CP1 = the
  model whose sword it draws; bristleback_viscous_nasal_stack CP1.y =
  stacks; bristleback_warpath CP3/CP4 = hands; lion_spell_impale flies
  itself (CP1 = velocity); lion_spell_mana_drain CP0 target, CP1 Lion;
  lion_spell_finger_of_death CP0 hand, CP1 target, CP2 its point.
- `lion_manadrain.mp3` is 4 s (repeatSound).

## Axe, Witch Doctor, Marci and Arc Warden (2026-12-02)

Built with `assets/build.ps1 axe witchdoctor marci arc_warden -NoMount`
while the user's dev server ran. Radiant's line got Marci and Arc Warden,
Dire's Axe and Witch Doctor (Dota's own sides; nine a side now,
`world/lineup.ts`). Each spell's header has Dota's numbers and what differs.

- **Marci's model is `marci_base`.** Dota names the file
  `marci_base.vmdl`, so the catalogue key isn't the hero id. `new-hero.mjs`
  now finds the catalogue entry whose `hero:` is the id when no entry is
  named after it (`modelKey`). `dotaAttack('marci')` finds no model under
  `marci`, so her index names her four punches. `/cinema` and the standees
  find her by the look's resource (`catalogueName`), so they already work.
- **Death Ward was merged into Witch Doctor's body.** `prepare_hero.py`
  merges every model in the hero's folder whose name starts with the hero's
  as a part; `witchdoctor_ward` matched. `SEPARATE` lists the ones that are
  their own unit or prop (it goes to units/props, a `witchdoctor_ward`
  catalogue entry).
- **Witch Doctor's Dota files say `witch_doctor`**, his model folder
  `witchdoctor`: `scripts/attacks.mjs` `npcName` maps it, or his attack
  isn't generated. Icons are `witch_doctor_*`. Marci's Bodyguard icon is
  `marci_bodyguard` (not the ability's internal `marci_guardian`).
- **`core/homing.ts` `homing`**: a Dota tracking particle that always
  arrives (CP1/CP4 a hidden marker on the target's chest, CP2.x speed).
  Paralyzing Cask (bounces chain through `arrive`), Death Ward's skulls,
  Spark Wraith.
- **Tempest Double** is an AI unit (`kinds.tempestDouble`: his model, his
  attack's particle and sounds, a blue tint), like Primal Split's spirits;
  the spell's `frame` casts a Spark Wraith for it every 4 s
  (`callWraith`). Dota's double is the player's to control, with his items.
- **Approximations**: no mana (Voodoo Restoration is free, with a 1 s
  cooldown so it can't flicker); Voodoo heals Witch Doctor at half rate
  (Dota: not at all) or it does nothing alone; Marci's Bodyguard barrier is
  hers only and Rebound bounds straight to the spot with no ally; Dispose
  throws mobs (`push` + `lift`) but only stuns heroes for the flight;
  Magnetic Field shelters Arc Warden only and dodges every blow from a unit
  outside (attacks and spells look the same here); Unleash's pulse radius
  is 400 (Dota's 800 is the fury's search radius).
- **Marci has no voice lines** in Dota (`voice.mjs`: no spawn lines); the
  others' groups match their spells (Axe's `ability_berserk`, WD's
  `ability_cask`), Counter Helix and Death Ward fall back to `cast`.
- **Cinema kits** (`cinema/moves.ts`): Axe calls the foes to him, helixes,
  culls; Witch Doctor's cask bounces through the enemies, Maledict bursts,
  Death Ward is a stage prop (`Battle.prop`, removed with the take); Marci
  throws, leaps (a lift to the landing) and unleashes a five-blow flurry;
  Arc Warden fluxes, calls a wraith, and his double is a tinted prop playing
  `aw_attack` while both shoot. Death lengths: axe 1.3, witchdoctor 1.967,
  marci 2.167, arc_warden 3.667; Marci's stun is `marci_disabled`.
- **Control points** (cpinfo): witchdoctor_cask CP1 target, CP2 speed;
  cask_explosion and ward_attack_explosion CP3; voodoo_restoration CP1.x
  radius, CP2 Witch Doctor; maledict_aoe CP1.x radius; ward_attack CP1
  target; deathward_glow CP2 the ward; marci_grapple CP1/CP2 the two ends;
  marci_rebound_charge_projectile CP1 velocity, CP2 speed;
  rebound_bounce_impact CP1/CP10; unleash_pulse CP1.x radius;
  arc_warden_flux_cast CP1 target, CP3 Arc Warden; flux_tgt CP2 the target;
  arc_warden_magnetic and arc_warden_wraith CP1.x radius; magnetic_cast and
  tempest_cast CP3 the point.
- **Self-test passed** (with batch one, below): models load, every
  damaging spell hits. Flux shows no damage there by design (the brutes
  stand together). Unverified in game: the particles' sizes, the ward and
  double models, Dispose's throw and Rebound's feel, the four in
  `/cinema epic`.

## Abaddon, Alchemist, Anti-Mage, Bane, Batrider and Beastmaster (2026-12-02)

The user asked for heroes six at a time, alphabetically, from the ones not
yet added; this is batch one. Built with `assets/build.ps1 abaddon
alchemist antimage bane batrider beastmaster -NoMount`. Each spell's
header has Dota's numbers and what differs.

- **Lineup rows.** Each side now fills rows of nine (`perRow`,
  `world/lineup.ts`), front row first, on the hero's Dota side (`"Team"` in
  its npc file: Good is ours). Antimage, Alchemist and Beastmaster joined
  Radiant's second row, Abaddon, Bane and Batrider Dire's. The player
  starts 330 behind the front row, behind the second; a third row (batch
  three) will need `behind` moved back.
- **`onHit` on unit kinds** (`mobs/ai.ts`): runs after each hit the mod
  deals for a unit, melee or shot. The Razorback's poison slow uses it.
- **Beastmaster's boar and hawk** were named like parts
  (`beastmaster_beast`, `beastmaster_bird`): added to `SEPARATE` before the
  import, so they are units. The hawks are flown by the mod (`model` +
  `move` above him, `bird_fly`, `bird_cast_dive_bomb`), since the mob AI
  walks; they can't be hit.
- **Batrider's torch is missing.** `batrider_weapon` (and the molotov) are
  one-bone items whose bone (`weapon`) isn't on his skeleton, so
  `prepare_hero.py` makes them props, not parts. Dota attaches them some
  other way; not solved. He rides without the torch.
- **No mana**: Anti-Mage's Mana Break keeps a pretend 750 pool per unit
  (refilling 10 a second), burns 74 a hit, deals 65% of it; Mana Void reads
  those pools (+250 for heroes, taken as spent). Fiend's Grip drains
  nothing. Chemical Rage and Voodoo-like regen use `player.heal`.
- **Attacks vs spells** (the game can't tell them apart): Counterspell's
  resistance is 15% of all damage and its shell reflects every blow;
  Enfeeble weakens only the target's blows on Bane by 70%.
- **Nightmare** wakes on damage from anyone but Bane: his spells and
  attacks call `baneTouched(entity)`, and the sleep checks `vitals` each
  tick. The sleeper stands still (Dota's alt-cast).
- **Aphotic Shield on an ally** is a 210 heal that bursts when it expires
  (the mod hears damage only to the caster).
- **Unstable Concoction** is a press-then-press (`recast`); the self-test
  throws it 0.8 s after brewing (`recasts`).
- **Voice groups**: Beastmaster's summons are `ability_summonsboar` and
  `ability_summonsbird` (`renamed`); Mist Coil, Corrosive Weaponry, Mana
  Break, Counterspell and Primal Roar use `cast`.
- **Sounds**: `Hero_Antimage.Counterspell.Absorb`'s audio isn't in the pak;
  Counterspell plays `.Target`.
- **Cinema**: kits for all six; `Battle.victory` now prefers a plain
  `victory` sequence (Anti-Mage's first match was a set's `slasher_victory`).
  Death lengths: abaddon 2.833, alchemist 3.167, antimage 1.333 (`die`), bane
  1.333 (`death_alt`), batrider 2.0, beastmaster 2.967. Face heights are
  estimates (mounted heroes tall: Abaddon 92, Alchemist 100, Batrider 84).
- **Control points** (cpinfo): abaddon_death_coil CP1 target; aphotic_shield
  CP1.x size; aphotic_shield_explosion CP5; alchemist_acid_spray CP1.x
  radius; concoction_projectile CP1 target, CP2 speed; concoction_explosion
  CP3; concoction_timer CP1.y seconds, CP2.x tenths; antimage_blink_start/end
  CP1 the model's place; antimage_counter and antimage_manavoid CP1.x
  radius; bane_sap CP1 target; bane_fiends_grip CP2 the unit;
  batrider_stickynapalm_impact CP1.x radius, CP3 point; _stack CP1.x count;
  batrider_flamebreak CP1 velocity; flamebreak_explosion CP3/CP5;
  batrider_flaming_lasso CP1 target; beastmaster_boar_attack CP1 target,
  CP2 speed; beastmaster_primal_roar CP1 end; primal_target CP1/CP2.
- **Self-test passed** (25 heroes, 2026-12-02): `model yes` for all six,
  the Razorback appears, every damaging spell hits (Unstable Concoction
  thrown, the hawks dive). Not seen in game yet: particle sizes, the hawks
  flying, the second lineup rows, the six in `/cinema epic`.

## Bloodseeker, Bounty Hunter, Broodmother, Centaur, Chaos Knight and Chen (2026-12-02)

Batch two of six, alphabetical. Built with `assets/build.ps1 bloodseeker
bounty_hunter broodmother centaur chaos_knight chen -NoMount` while the
user's `modlock dev` ran (so no mount, no self-test). Each spell's header
has Dota's numbers and what differs.

- **Bloodseeker's ids.** His model folder is `blood_seeker`, so the hero id,
  `dotaModels` key and `dotaAttacks` key are `blood_seeker`; Dota's hero
  name is `bloodseeker` (npc file, sounds `hero_bloodseeker.*`), and his
  voice files are `blod_*`. `scripts/attacks.mjs` `npcName` and
  `scripts/voice.mjs` `voName` now map `blood_seeker` -> `bloodseeker`
  (the first build skipped his attack: "no npc_dota_hero_blood_seeker.txt").
- **Centaur's Diretide set** (`diretide_*` in his folder) would have merged
  on top of his default parts: `prepare_hero.py`'s `variant` regex now also
  skips `diretide` and `_original` (Broodmother's `broodmother_original`).
- **Strength.** Centaur's Double Edge, Retaliate and Stampede scale with
  strength; the mod has no attributes, so `heroes/centaur/spells/strength.ts`
  is a level-18 Centaur's 100.
- **New shared pieces.** `heroes/common.ts` `hurtSelf` (Double Edge,
  Bloodrage's drain: stops at 1 health) and `placeAt` (a mob's body and AI
  position, or a hero's teleport: Reality Rift, Chen's recall). SimpleSpell
  `afterCast(spellId, ctx)` runs on every spell after any cast (Shadow Walk
  ends on casts but Track's). Unit kinds `spiderling` and `phantasm`
  (`mobs/kinds.ts`).
- **Holy Persuasion** removes the enemy unit and spawns a copy of its kind
  on Chen's team (`persuaded_<kind>`, mortal, Dota creep health 550/300);
  a lane creep's slot refills itself (mobs/creeps.ts). With no creep under
  the crosshair it recalls his creeps after 3 s.
- **Amps on the caster's own damage only** (the mod can't change other
  players' damage or attack speed): Track +14%, Reality Rift +30% (Dota's
  -7 armor), Penitence +40% (for +80 attack speed), Bloodrage +24% spell amp.
  Bloodrage is self only. Divine Favor's armor is a 50% damage cut on Chen
  alone; an ally gets 40 health a second.
- **No gold**: Jinada's steal and Track's bounty are the look only.
- **Stampede** stops trampled units dead for 3 s (Dota's
  `slow_movement_speed 100`, `slow_duration 3`), trample radius 160.
- **Spawn Spiderlings** hatches 6 only when the infested unit dies within 4
  s; the immortal lane creeps never do, so test on mobs (`/mobs N`).
- **Voice groups** (`renamed` in core/voice.ts): Bloodrage `ability_blodrage`,
  Blood Rite `ability_blodbath`, Shadow Walk `ability_windwalk`, Reality
  Rift `ability_realrift`, Divine Favor `ability_test` (Test of Faith),
  Hand of God `ability_handgod`. Centaur has only `hoof_stomp` and `cast`.
- **Lineup**: Bounty Hunter, Centaur and Chen join Radiant's second row,
  Bloodseeker, Broodmother and Chaos Knight Dire's (15 a side, two rows).
- **Cinema**: kits for all six; Chen's finisher is Hand of God's light, then
  two of his bolts. Face heights are estimates (mounted Centaur 105, Chaos
  Knight 96, Chen 90).
- **Control points** (cpinfo): bloodritual_ring/explode CP1.x radius, CP3
  the centre; bloodseeker_rupture on the unit; thirst_owner on him;
  suriken_toss steered by core/homing; jinada CP1 path end (the hunter);
  track_cast CP1 target; track_shield overhead (Marks height 120);
  broodmother_web CP1.x radius, CP2/CP3 centre; spin_web_cast CP1 end;
  web_cast (the spiderling spit) homing; centaur_warstomp CP1.x radius;
  centaur_double_edge CP4 start, CP5 end; centaur_return CP1 the attacker;
  chaos_knight_reality_rift CP1 start, CP2 end; chen_penitence_proj homing;
  chen_teleport CP1 end.
- **Not yet run or seen**: the self-test and cinematest (the dev server
  was up), every particle's size, the webs on the floor, the spiderlings
  and phantasms (their models riding units), invisibility on Shadow Walk,
  Reality Rift's pull on a hero, the six in `/cinema epic`.

## Meepo, and Tab switches units (2026-12-04)

Built with `assets/build.ps1 meepo` (nothing was running, so it mounted).
Each spell's header has Dota's numbers and what differs.

- **Divided We Stand is passive, as in Dota.** Three clones
  (`mobs/kinds.ts` `meepoClone`: his model, swing, 900 health, 65 damage =
  his 49 + Ransack's 16) appear on his first frame and again after each
  respawn; they leave when he dies. Ability 4 calls back fallen ones (30 s).
  Not ported: "if any Meepo dies, they all die" (a clone the AI walks into
  a fight would kill the player), shared items, separate cooldowns.
- **Clones' AI**: they fight the nearest enemy, walk back to him when none
  is near (`followsOwner`, new in `mobs/ai.ts`), throw their own Earthbind
  every 10 s at an enemy within 800 (`divided_we_stand.ts` frame, via
  `throwNet`), and pop back beside him if 3500 behind.
- **Poof** always takes every clone along (Dota's alt-cast): the Meepo
  nearest the crosshair is the destination (himself if he is nearest), each
  Meepo deals 140 in 400 where it leaves and where it lands (once for a
  self-poof). Clones are rooted and loop `poof_anim` while he channels.
- **Ransack** heals every *other* Meepo (current Dota text), so with no
  clones it only adds damage. A clone's hit calls `ransackHit` from its
  kind's `onHit` (kinds.ts imports heroes/meepo/spells/ransack.ts; that file
  must not import kinds.ts).
- **Earthbind's projectile** (`meepo_earthbind_projectile_fx`) steers
  itself: CP1/CP4 a marker on the landing spot, CP2.x the speed (857). The
  net on each rooted unit is `meepo_earthbind` (`Marks`, CP0 only).
  `meepo_divide_we_stand` is the same kind of projectile, flown with
  `homing` (team -1, an ally) from him to each new clone.
- **Tab** (`core/control.ts`): `followAction(player, 'scoreboard')` hears
  Tab on whatever key it is bound to; it swaps the player with their next
  `controllable` unit (Meepo's clones, Tempest Double, phantasms): positions,
  facing and health shares trade, since the mod can't put a player inside
  an NPC. `/tab` does the same. Tempest Double and phantasms also got
  `followsOwner: 400`.
- **Deadlock's Tab scoreboard lives in the top bar.** There is no
  'scoreboard' HUD part, and `followAction` doesn't stop the game's own
  action, but the scoreboard is the `TopBar` panel with class
  `gScoreboardOpen` (citadel_hud_top_bar.vxml_c), which the `topBar` part
  hides. Every hero now hides `topBar` (simple.tsx and Invoker's
  `stockHud`), so the scores, portraits and clock across the top are gone
  too.
- **Lineup**: Dire (16 a side). **Cinema**: kit (net, poof beside the foe,
  three Meepos poof in for the finisher), `deathSeconds` 1.667, face height
  52 (estimate).
- **Tested headless**: self-test `meepo model yes`, three `meepo_clone`
  with their model, Poof 7 hits / 980 on the brute, the attack 84 (Ransack
  in it); `tab switched` for Meepo (3 units) and Arc Warden (landed 0-102u
  from the copy's spot: bodies push). Rehearsal `meepo errors 0 finisher
  felled the foe`. Not seen in game: every particle's size, the net's
  flight, clones riding units, whether hiding `topBar` hides all of the Tab
  screen (the cursor Tab frees may still show).
- **Self-test gap found**: the bot dies in Centaur's turn (Double Edge
  leaves it at 1, the brutes finish it), so Chaos Knight's turn is skipped
  (`bot not alive for chaos_knight`). Not fixed.

## Roshan, the Aegis, and /cinema roshan (2026-12-04)

The user asked for Roshan, "extremely epic", with a `/cinema roshan` film:
3-4 heroes against him and a couple of enemies. Then: Invoker always in it,
opening with a Cold Snap into Roshan's Linken's Sphere and saying "Did I mix
my magics?" (`invo_failure_06`).

- **The model.** `models/creeps/roshan` (`$otherFolders` in build.ps1,
  `creeps` in catalog.mjs `modelDirs`, a line in release.ps1). The folder
  holds `roshan_hat_fx` (a Frostivus hat); `prepare_hero.py`'s `variant`
  regex skips `_hat_fx`. The Aegis (`aegis`) and `babyroshan_statue` are props.
  Sequences: `roshan_attack`/`2` (2 s), `roshan_bash`, `roshan_slam` (1 s),
  `grab` (2 s), `roar` (1.83 s), `roshan_stun`, `roshan_die_hat` (0.77 s).
- **The pit** is Deadlock's Mid Boss room under mid (the "Temple"): the
  camp `neutral_camp_midboss` and an `npc_super_neutral` spawn at (0, 0,
  -832), lit by a `light_rect` from z -896 to -192, so the room is about
  2700 across with its ceiling near z -190 (640 over the floor). Entrances
  at x ±1360 and y ±1150 (the tunnels). Lower floor (z -896) in rings
  around (±400, ±600).
- **The live boss** (`mobs/roshan.ts`): a scripted unit on the
  `npc_super_neutral` body, team 4 (neutral: both teams' heroes are his
  foes), 6000 health, 75 a blow every 1.8 s. `leash: 1100` (new in
  `mobs/ai.ts`: a leashed unit only fights inside that range of its `home`
  and walks back when there's nobody). Bash on his blows (15%, +50, 1.65 s
  stun), Slam every 10 s (350, 70, 50% slow 4 s), Grab and Throw every 14 s
  on a player within 300 (stun, then a teleport with a velocity (a launch) flings them; 200 a second
  later), Revenge Roar once under half health (600, 50, 2 s disarm). Dota's
  particles: `roshan_bash`, `roshan_slam` (CP1 radius), `roshan_roar`,
  `roshan_spawn`, `roshan_death` (holds the Aegis starfall and spotlight).
  He comes back 3 minutes after he falls.
- **On by default** like the lane creeps (he arrives once a hero is alive).
  `/roshan` (in the pit), `/roshan here` (500 in front of you), `/roshan off`.
  The headless tests turn him off (`setRoshanWanted(false)`).
- **The Aegis.** Drops 2 s after he dies (the model and `dropped_aegis`);
  the first hero to step within 90 takes it, for 5 minutes. A lethal hit on
  its holder (main.ts `onDamage`, before the heroes' own `incoming`) does 0:
  frozen 2.5 s under `aegis_respawn_timer` (CP1.x the seconds), then a full
  heal, `aegis_respawn` and the Wraith King reincarnation sound.
- **The film** (`cinema/roshan.ts`): Invoker plus five more (named or
  random, `epicHeroes(named, 5, ['invoker'])`): three Radiant, two Dire.
  Roshan is a battle fighter with `side: 'n'`, `size` (heroes stand off
  further), `interval` and `boss` (others' spells can't lift, hex, walk or
  teleport him: `Battle.stride` is his own walk; stuns hold him 0.5 s). His
  attack is `setAttackLook('roshan', ...)`, set before the Battle is built
  because `prepareAttack` keeps the first look. The Dire wait unseen
  (`fade 0`, held) behind him until they blink in (`blink_dagger_start/end`).
  Beats: the pit, roar, four introductions, versus, charge, Linken's
  (`immunity_sphere`, `DOTA_Item.LinkensSphere.Activate`), first spells,
  Bash, Sun Strike, Slam, second spells, Grab and Throw, Ambush!, the turn,
  Revenge Roar, two ultimates on the Dire, two on Roshan (Invoker's last),
  "Roshan has fallen to the Radiant!" (the announcer,
  `announcer_roshan_fallen_rad`), the Aegis, Invoker takes it
  ("Immortality!", `invo_immort_01`), Radiant Victory. About 80 s. The
  live Roshan steps out of the pit for the take (`pauseRoshan`).
- Unverified (no renderer): the camera heights under the pit's ceiling,
  Roshan's size against the heroes, whether the throw's `setVelocity`
  launch carries a hero (it's the documented launch call), the
  slam's CP1 radius, the Aegis prop's scale. Ask the user.

## AI heroes, the live rematch, /enemies and Dota items (2026-12-04)

The user asked, in this order: "Rematch the cinema battles for real", AI
enemy heroes, Dota items. All three stand on one piece: an AI hero
(`bots/hero.ts`), a bot playing one of the mod's heroes with its real
kit. The `ai-heroes` skill has the procedures and pitfalls.

- **AI hero.** `addBot` with the hero's base, the hero's `Look`, and the
  hero's own instance; a brain drives it with `player.drive` and presses its
  keys through `instance.input` (Fire, the spell keys) or `instance.command`
  (Invoker's `cast <combo>`). `HeroDefinition.ai` holds the kit
  (`simpleHero` fills it). Its aim is its own trace to the foe's chest.
- **`/rematch [join] [heroes]`** plays the last `/cinema epic`, `/cinema
  10` or `/cinema roshan` live: same heroes, same sides, from the film's
  spots (`battleSpots` in epic.ts); gather, countdown, fight, the last side
  standing wins, the bots leave 8 s later. After `/cinema roshan`: Invoker
  and three at the pit's south mouth against the live Roshan, the two Dire
  in the north tunnel until he's under half health (or 25 s), then they
  blink in. `join`: you play the first Radiant hero.
- **`/enemies`, `/allies [n] [heroes]`**: AI heroes on the Dire or your
  side, 1400 ahead or beside you, that hunt within 4000, respawn at their
  spot, and carry two random items each. `/bots` reports, `/bots off` clears.
- **Items** (`items/`): Blink Dagger, Black King Bar, Force Staff, Eul's
  Scepter, Shiva's Guard, Scythe of Vyse, Dagon 5, Refresher Orb, with
  Dota's particles, sounds and icons (`dotaItemIcon`, the CDN's `items/`
  folder via `scripts/icons.mjs`). On Item 1/2/4 (Z X V), whichever the hero
  leaves free (Invoker: V only); Item 3 stays look-around. `/buy`, `/sell`,
  `/items [cost on|off]` (free while off, the default).
- **Black King Bar** is spell immunity in `core/status.ts`
  (`spellImmune`: every status effect refuses it, and `dealDamage` drops
  `kind: 'spell'` hits; `hurt` counts a source with "attack" in it as an
  attack).
- **Found on the way:** the mod's own `damage()` never reaches `onDamage`,
  so the Aegis (on Roshan's scripted blows) and anything else that changes
  hits must be a filter in `core/hits.ts` (`dealDamage`). Spells (`hurt`),
  unit blows and Roshan now go through it.
- **Tests:** `rematchtest` (a 2v2: about 20 s, every hero cast, all stayed
  on the bridge), `rematchtest roshan` (Roshan about 30 s, the ambush at
  21.6 s, Radiant won), `enemiestest` (both sides fought, died, came back;
  items used at their cooldowns), `itemstest` (every item used; Dagon 800,
  Shiva's 200 each, BKB immune, Blink 411).
- Unverified: Force Staff's dash on a human (the test bot faced its base's
  wall), Black King Bar's avatar and every item's look, whether AI heroes
  get stuck on mid's geometry, how many bots the game takes (six joined in the tests; a 5v5 rematch needs ten).

## Lina, Zeus and Tidehunter (2026-12-04)

Built with one `assets/build.ps1 lina zeus tidehunter -NoMount` (the user was
playing), then one worker per hero (Oracle Command). Each spell's header has
Dota's numbers and what differs. Lina and Zeus are Radiant (`ours`),
Tidehunter Dire; all three have a cinema kit (`moves.ts`) and an estimated
face height (Lina 62, Zeus 66, Tidehunter 80: not yet seen).

- **Lina** (on `hero_gigawatt`): Dragon Slave runs the server's line at
  1200/s alongside the self-flying particle; Light Strike Array 0.5 s then a
  2.4 s stun; Laguna Blade 690 after 0.25 s from her hand. **Fiery Soul**
  stacks from her own spell hits (`stoke`, once per cast): +10% attack
  speed a stack (Dota's +28 would triple a shooter's rate), haste from 4
  stacks (no fractional move speed for players).
- **Zeus** (folder `zuus`, on `hero_gigawatt`): **Static Field** is a flat 5%
  of current health on every spell hit, through `zap()` (no key). Arc
  Lightning's cooldown is 2.5 s (no mana). Heavenly Jump is a `player.move`
  arc, stopped by a wall trace; its looks are the `zuus_shard_*` particles.
  Thundergod's Wrath hits enemy heroes only (players and AI heroes) and
  won't cast with none alive.
- **Tidehunter** (on `hero_atlas`): Gush's -6 armor is +26% to attacks on
  the target (a hit filter). Kraken Shell blocks 75 (half from non-heroes)
  of the mod's attacks and 30% of each Deadlock gun hit (at most the block);
  it cleanses after 450 damage within 7 s. Anchor Smash weakens the
  attacker's attacks 40% (hit filter + `incoming`). Ravage's server ring runs
  at 725/s to 1250; heroes hit are stunned in place (lift moves mobs only).
- Unverified in game: particle sizes (Light Strike Array's CP1, Ravage's
  ring radii, Anchor Smash's CP2), Fiery Soul's flames on her hands, Heavenly
  Jump's feel, Kraken Shell's gun share, the three face heights.

## Bug hunt and targeting (2026-12-04)

- **Targeting sees the game's creeps.** `enemiesOf` also lists the game's
  own `npc_trooper`, `npc_trooper_neutral` and `npc_super_neutral` (kind
  `'npc'`, read once a frame), so unit-target spells work on lane creeps and
  neutrals. `pickTarget` now measures range level from the caster with
  grace, takes the unit standing where the crosshair's trace stopped (a Dota
  model riding a hidden body, or the floor at its feet), and `alongRay`
  scores the body from feet to head. AI heroes, mobs and Roshan ignore
  `'npc'` targets (bots/hero.ts foes, mobs/ai.ts, mobs/roshan.ts). Push and
  lift still move mobs only.
- **Reading bodies every frame upsets the mod's creeps** (2026-12-05): the
  first version read every trooper's fields each frame (the AI calls
  `enemiesOf` per unit per frame), the mod's own creep bodies included, and
  the mid creeps drifted up the lane mid-fight (`creepstest`: positions
  moving 100-400 between 12 s and 25 s; the baseline holds still). Now the
  AI, Roshan, AI heroes and mob projectiles call `enemiesOf(team, false)`,
  and `natives` skips every body in `addOwnedBodies` (mobs/ai.ts) and the
  players' pawns. Even the `FindEntities` calls alone each frame left a
  small drift, so keep the game-unit lookup to spells.
- **`Marks` end by themselves** at their `until` (core/dotafx.ts), even when
  nothing sweeps them: Witch Doctor's Maledict, Axe's Battle Hunger and
  Marci's Dispose marks used to stay forever.
- **Witch Doctor**: Maledict ends at 12 s (30 a second, Dota's), and drops
  its look when the unit dies; Paralyzing Cask hits then bounces 6 times
  (0.1 s apart, 1200 speed, 0.8 s stun), to any unit including creeps.
- **Spells whose `frame` stops at death** now end on `died`: Cold Feet, Ice
  Blast's tracer, Ice Vortex, Healing Ward. Tickers guarded by a "running"
  flag (Curse of Avernus, Magnetize) restart after a world reload.
- Numbers to Dota's: Chaos Bolt 900 speed, Earthbind 1200; the lasso breaks
  when Batrider dies; Ice Blast shatters heroes and creeps (via `vitals`).
- Not verified in game (the user was playing: no self-test ran).

## Dark Seer (2026-12-05)

Built with `assets/build.ps1 dark_seer`; Dire (`theirs`). Dota's top-level
numbers, Dota particles and sounds on every spell, his punch attack
(`attack_anim`, `attack_alt1_anim`) with Hero_DarkSeer.PreAttack/.Attack.

- **Vacuum**: point, 600 range, 550 radius, 0.4 s cast point. Enemies are
  stunned and pulled to its center over 0.6 s (mobs and heroes moved by
  `placeAt` each frame, kept on the floor, each stopping 60 short of the
  center), then take 250. The game's troopers and neutrals can't be moved,
  so they are only stunned. 20 s cooldown (Dota 26). dark_seer_vacuum
  (CP1.x the radius).
- **Ion Shell**: on the allied hero under the crosshair, else an allied mod
  unit there (his replicas, summons), else himself (heroes/dark_seer/bodies.ts
  `friendUnderAim`). 90 a second (0.5 s ticks) to enemies within 275 for
  26 s, 9 s cooldown. Shells on different units stack, and they outlive his
  death. Friends only (Dota also allows enemies). dark_seer_ion_shell (CP1
  50) and _damage (CP1 the victim). The _lp loop is repeated every 5.3 s.
- **Surge**: `haste` refreshed every 0.5 s for 6 s on an ally hero or
  himself. A fixed boost, not Dota's 550. "Can't be slowed" isn't ported:
  the slows on heroes are game modifiers the mod can't remove. On himself
  his run becomes Dota's surge_run_anim. The Look reads `options.run` every
  frame, so swapping the options object is enough, with no reattach.
- **Wall of Replica**: a 1300 wall at the crosshair across the aim, 30 s,
  60 s cooldown (Dota 80). An enemy hero touching it (a sign change across
  the line, or within 48 of it; once a second) is slowed 40% for 1 s and
  takes 55. The first touch makes a replica: heroes/dark_seer/replica.ts
  builds a UnitKind at runtime from `lookOnPawn(e).options` (model, idle,
  run, purple tint) and `dotaAttacks` (melee or its projectile, 90% damage,
  half the hero's health for Dota's 200% damage taken), plus the
  normal_punch_replica_bodyfx shimmer. Replicas follow him and fall with
  the wall. They are not `controllable`: Tab swaps places with a copy, which
  only reads as control when the copy looks like the hero.
  dark_seer_wall_of_replica (CP0 and CP1 the ends), with _replicate on the
  copied hero. The _lp loop is repeated every 6.2 s.
- **Voice**: `renamed` 'dark_seer/wall_of_replica' -> 'ability_wallr'. Ion
  Shell has no Dota line group, so it uses his generic cast lines.
- **Gaps**: replicas have no attack sounds (`attackSounds` in core/attack.ts
  isn't exported). Not self-tested (the dev server was up when he was
  built). Unverified in game: every particle's size and look (the vacuum
  radius, the shell at CP1 50, the wall upright with CP2 unset), how a hero
  pulled by Vacuum feels, the surge run, the replicas' tint and projectiles.

## Clockwerk, Clinkz and Dark Willow (2026-12-05)

The next heroes alphabetically after Chen, with Dark Seer above. Built with
`assets/build.ps1 <hero>`. Clockwerk (`rattletrap`, on hero_atlas) and Dark
Willow (on hero_gigawatt) join `ours`, Clinkz (on hero_gigawatt) `theirs`.
Dota's top-level numbers, Dota particles and sounds on every spell (each
file's header has the details), attack sounds in `attackSounds`
(core/attack.ts), cinema kits in cinema/moves.ts, face heights in
showcase.ts (rattletrap 62, clinkz 58, dark_willow 56: estimates).

- **Clockwerk**: Battery Assault (a pulse every 0.7 s on a random enemy in
  275, 95 and a mini-stun, 10.5 s), Power Cogs (a ring of 8 cog models for
  8 s, held in code: units inside are put back at the edge each frame, one
  outside touching a charged cog takes 292 and is flung 300; nothing can
  attack the cogs), Rocket Flare (to the crosshair, 8000 reach, 600 radius,
  200 and a 0.4 s root for Dota's 100% slow), Hookshot (3000, latches onto
  enemies or allied heroes, reels him in as a channel, 275 and a 1.6 s stun
  where he lands and to those he bowls through). His attack uses his own
  attack_anim/attack_alt_anim (the catalogue listed the Paraflare set's).
- **Clinkz**: Strafe (+240 attack speed for 3.5 s, archers within 1200 get
  40%), Searing Arrows (the key toggles Dota's autocast, on by default; +65
  with its own projectile; left out of the AI's spells, which would turn it
  off), Death Pact (a creep or one of his archers within 700, 2 charges: a
  400 pool that takes hits before his health for 45 s, since max health
  can't be raised), Skeleton Walk (invisible and hasted up to 45 s; his first
  attack or a spell other than Strafe and Death Pact ends it, and 4 immobile
  Skeleton Archers (clinkz_archer, heroes/clinkz/archers.ts) rise for 30 s).
- **Dark Willow**: Bramble Maze (8 brambles in a 500 ring at the crosshair
  for 12 s; the first enemy within 90 of one is rooted 2.5 s and burned 65 a
  second. The middle is hollow, as in Dota: a unit standing at the centre
  isn't caught, so the self-test's brute takes no damage from it), Shadow
  Realm (5 s untargetable: invisible to enemies, the mod's attacks and the
  game's hits on her zeroed; her next attack adds up to 360, full at 3 s),
  Cursed Crown (target within 700, a 4 s fuse, then a 2.4 s stun in 360; no
  damage, as in Dota), Bedlam (Jex orbits her for 5.5 s, hitting the nearest
  enemy within 300 for 150 every 0.25 s). Terrorize (her ult swap) isn't
  ported.
- **Tests**: self-test (39 heroes, the limit raised to 540 s): every spell
  that deals damage did, Power Cogs aside (the brute never touched a cog
  from outside). `cinematest`: all 39 kits `errors 0 finisher felled the
  foe`, the showcase, epic 4, epic 10 and roshan ended by themselves.
- **Unverified in game**: particle sizes, the cogs' knockback, Hookshot's
  reel past walls, Shadow Realm's feel, the archers' aim, the face heights.

## /cinema roshan fixed: Invoker in a wall, the Aegis walk (2026-12-05)

The first room/sight round (core/nav.ts) made the Roshan clip worse: Invoker
stood in a corner off camera the whole fight and his Aegis walk wasn't seen.

- **Cause** (headless `[cinema] frame` logs): his mark was *under the pit's
  south wall* (floor found below the wall, z -896 where the pit is -832),
  so every walk he tried was blocked at length 0; a3, Roshan and a Dire
  hero were sunk into the dais the same way. The pit's floor is an octagon
  about 1300 across at z -832, its mouth x -320..440 at y -480, low
  128-high blocks at x ±100, y ±360..400.
- **Placement**: `standSpot(..., { within })` (core/nav.ts) only takes a
  spot from which `within` (the pit's middle, or Roshan) is in sight at head
  height, so no mark lands in a nook behind a wall; tolerance 40 keeps it on
  the pit's own floor. The charge and the Aegis use it too.
- **Walking**: `reach` casts its knee/chest rays level over the higher of
  two floor samples, so a stair or ramp (a climb of up to 40) is no wall.
- **Camera** (cinema-camera): the fight beats share one live `battleShot`
  built with `fit()` (cinema/shots.ts), a still camera that reframes to keep
  every fighter in frame; the ambush, immortality (Invoker's live chest and
  the Aegis) and victory shots are `fit(...)` too. The director logs
  `[cinema] frame <beat>` with each fighter's visibility.
- Headless (`cinematest roshan`): Invoker fights at (-432, -65), in view in
  every fight beat; his Aegis walk takes 2.0 s and the immortality shot has
  him in frame 24 of 28 checks; the clip ends by itself (99.7 s). Epic 4 and
  epic 10 end by themselves. How it looks still needs the user's eyes.

## /match: a 6v6 on the three lanes (2026-12-05)

`/match [west|mid|east] [heroes...]`, `/match status`, `/match off`
(bots/match.ts): you and five AI allies (team 2, Amber, south) against six
(team 3, Sapphire, north), two per lane per side.

- **Lanes** are the map's own trooper paths: `scripts/lanes.mjs` reads
  dl_midtown's `lane_marker_path` entities (lanes 1, 4, 6 = west, mid, east,
  four parallel slots each) into `world/lanes.gen.ts`; `world/lanes.ts`
  walks them. AI heroes walk their lane to a front at 47% of its length
  (60% once both lane enemies are dead), fight near the lane, go home under
  30% and come back after dying. Match heroes take half of each hit.
- **Bot limit**: the game took 12 in the headless test (a stand-in for the
  player + 11): 11 of 11 joined. Bots join in rounds so a refusal leaves
  the lanes even.
- **AI heroes ignored nothing in mid**: `bots/hero.ts` foes skipped kinds
  matching /creep/, but the mid creeps' kinds are `dire_melee` etc., so
  /match's mid bots fought the immortal creeps forever (no mid kills after
  40 s). Now it skips `kind.immortal` units; mid fights resume (`matchtest`).
- Headless check: `modlock dev --no-game -- matchtest [west|mid|east]`.
  Random hero picks don't follow Dota sides. Unverified in game: how the
  lane walks look, and whether the player's own lane partner helps them.

## Linux (CachyOS, 2026-12-07)

The user moved to CachyOS only. Everything runs there; Windows still works
(`play.ps1`, `assets/build.ps1` now wraps `assets/build.mjs`, the release).

- **`scripts/platform.mjs`** is where every script gets its paths: modlock
  (`~/.local/bin/modlock` on Linux), Modlock Tools, Steam's libraries (it
  reads `libraryfolders.vdf` under `~/.local/share/Steam`, `~/.steam/steam`,
  Flatpak), Deadlock (1422450) and Dota (570). Importing it sets
  `DEADLOCK_DIR`, `DEADLOCK_VPK` and `DOTA_VPK`, so the exporter and child
  scripts inherit them. New scripts import from it, never hard-code a path.
- **The resource compiler** (`compile()` there) is Windows-only. On Linux it
  runs as `<Steam Linux Runtime>/run -- <Proton>/proton runinprefix
  Z:\...\resourcecompiler.exe ...`, the way modlock runs `modlock-host`
  (`session/proton.go` in the modlock repo): the newest numbered Proton, else
  Experimental (`MODLOCK_PROTON` overrides), the runtime its
  `toolmanifest.vdf` names (Experimental wants app 4183110,
  SteamLinuxRuntime_4), a prefix of our own at
  `~/.cache/invoker-deadlock/proton` (`INVOKER_PREFIX`), `PROTON_USE_WINED3D=1`
  as modlock-sdk's compile checks use. Absolute arguments become `Z:\...`
  paths. The exit code comes through `runinprefix`. Each call costs about
  1.3 s of container start (measured with a stand-in exe), so a first build
  with every voice line is slower than on Windows.
- System Wine (11.23) hung in `wineboot` headless; Proton didn't. Use Proton.
- **dota-export** builds natively (`dotnet-sdk` 10). VRF pulls in
  SkiaSharp's Linux natives, so materials convert as before. Sound uses
  `ffmpeg` off Windows (tools/dota-export/README.md). Export, prepare_hero.py
  (`python3`) and material conversion were run on Lina, and a voice line
  converted to MPEG-1 44.1 kHz with the silent first frame (2026-12-07).
- **Mount:** Linux lets a folder be replaced while the game holds files in
  it, so `mount.mjs` refuses when `deadlock.exe` or `modlock-host.exe` is
  running instead of relying on the rename failing.
- **Case.** Linux paths are case-sensitive, Wine's and the game's lookups
  aren't. The exporter already dedupes names case-insensitively; a script
  that `existsSync`s a path named inside a Valve file may need to match case.
- **A build without the tools wiped the catalogue** (2026-12-07, first try on
  the fresh machine): no Modlock Tools and no modlock, so every compile
  failed ("missing" lines), the mount failed, and `catalog.mjs` found no
  models and wrote an empty `core/models.gen.ts`. Now build.mjs checks
  the compiler, modlock, Proton and ffmpeg before anything, a bare
  `build.mjs` with nothing built asks for hero names, and catalog.mjs never
  writes an empty catalogue.
- **`build.mjs --all`** builds everything: the model list is each folder
  under `heroes/` plus tiny_01 (first: Tiny's tree), gyro and vengeful
  (standing NPCs) and the other folders; then voice.mjs before
  dotasounds.mjs, `modlock build`, and a stamp at `.cache/built-all.json`.
  `./play.sh` runs it when the stamp is missing (`--rebuild` forces it). The
  README's hand-written list was stale: it lacked clinkz, dark_seer,
  dark_willow, lina, rattletrap, tidehunter and zuus.
- **A partial build rewrites `core/models.gen.ts`** with only the models
  built so far (the catalogue lists what's compiled). After building just
  Invoker it held only Invoker; `--all` restores the rest.
- **Compile in batches** (`compileMany` in platform.mjs). The first full
  build ran one Proton start per file, about 2.3 s each: well over two hours,
  most of it start-up (2,887 particles alone). `compileMany` writes the
  compiler lines into one `.bat` and runs it with `proton runinprefix cmd /d
  /c`, 100 files per start: 20 icon textures took 15 s with a fresh prefix.
  build.mjs (each hero's files), particles.mjs, voice.mjs and dotasounds.mjs
  use it, then check for the built files; anything that didn't build is
  compiled again on its own to print why. Single `compile()` stays for
  one-off files.
- **Brewmaster's Earth spirit, fixed** (2026-12-07). The fresh-install bug
  under Releases (VRF 20.1.7467 exports `brewmaster_earthspirit` with an
  empty AnimationList, so it merged into Brewmaster as a body part and
  `modlock build` failed on `dotaModels.brewmaster_earthspirit`) stopped the
  first Linux `--all`. `restore_animations` in prepare_hero.py rebuilds an
  empty list from the model's own `<model>_<name>.dmx` files (meshes, LODs
  and longer-named models' files left out), taking activity and looping from
  a sibling with the same animation (the Void spirit's `earthspirit_*`), else
  from words in the name. The source path is the meshes' folder (a first try
  wrote `heroes/brewmaster/...` and every node failed to resolve). The
  catalogue entry matches the Windows one. Only this model has an empty list
  among all 45 folders.
- **The first Linux build, done** (2026-12-07): every model, 174 icons, all
  2,887 exported particles (all 338 the code names), 1,555 voice lines, 585
  spell sounds, `modlock build`. `core/particles.gen.ts` lists 276 fewer
  particles than the Windows build: child effects no spell names (the
  Windows build's leftovers). Voice line lengths differ by ~0.02 s (ffmpeg
  decodes them, not ACM).
- **First real compile through Proton worked** (2026-12-07): Invoker's
  models, materials and icons compiled (108 files).
- **Not yet run on Linux (as of 2026-12-07):** the compiler itself (Modlock
  Tools wasn't installed), `modlock dev`, the self-test, mounting into the
  Proton game. Record what breaks here.

## Breakages

What a Deadlock or Modlock update broke, and the fix. Keep this section last.

- **Traces return nothing** (self-test, 2026-12-01, Modlock v0.1.116):
  every trace logs `signature 'physics.trace-shape' matched 2 times in the
  module image`, so `floorAt` finds no floor (`floor under trooper ...
  FAIL`) and the spawner recycles every mob as `stuck`; Invoker's combos
  after Ghost Walk then show `mobs none`. In game the standing NPCs all
  stood on one spot (`[npcs] placed 11 of 11` with 11 equal positions).
  **Fixed by Modlock v0.1.122** (`modlock update`): no trace errors and the
  NPCs spread out again. A new Modlock also holds `invoker_local` while its
  dev server runs, so mounting needs it closed (live-session skill).
