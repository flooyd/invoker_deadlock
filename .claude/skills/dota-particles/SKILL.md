---
name: dota-particles
description: Use Dota 2's own particle effects (spell visuals, attack projectiles) in the mod — export them from Dota's pak, compile them for Deadlock, find their control points, and play them with dotaFx/play. Use when a spell should look like Dota, an effect is missing or tiny, or a Dota particle won't compile.
---

# Dota particles

The pipeline, in order:

1. **Name it in code** with a Deadlock fallback, at module level:
   ```ts
   const clap = dotaFx('particles/units/heroes/hero_brewmaster/brewmaster_thunder_clap.vpcf',
                       'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
   ```
   `dotaFx` declares the Dota path for precache when it is in
   `core/particles.gen.ts`, and the fallback otherwise.
   - When the stand-in needs different control points, or there is none, use
     `dotaOnly(path)`: the path, or undefined if it didn't compile. Branch on
     it (`if (DOTA.x) play(...) else fx(...)`) or use `playIf`.
     `heroes/invoker/fx.ts` is the worked example.
   - Write the path as one literal string: the script reads it from the
     source.
2. **Export and compile.** Run `node scripts/particles.mjs --code`. It
   reads every `dotaFx('particles/...')` and `dotaOnly('particles/...')` under
   `heroes/`, `core/`, `mobs/` and `world/`, exports
   the files and what they reference (`tools/dota-export export`), raises
   behaviour versions below 5 to 5, compiles them, and rewrites
   `compiledParticles`.
   - `node scripts/particles.mjs <vpcf>...` does one path; `--list` shows what
     is compiled; `--force` re-exports.
3. **Check every path compiled.** The script's summary only counts. Run:
   ```bash
   for p in $(grep -rhoE "dota(Fx|Only)\('particles/[^']+'" heroes core mobs | sed -E "s/dota(Fx|Only)\('//;s/'//" | sort -u); do grep -q "$p" core/particles.gen.ts || echo "NOT COMPILED $p"; done
   ```
4. **Find the control points.** Run `node scripts/cpinfo.mjs <vpcf>`. It
   prints `cpN <- Operator.field` for the file and its children. Read it
   before choosing `points` or `follow`.
5. **Play it:**
   ```ts
   play(fx, at, { points: { 1: { x: radius, y: radius, z: radius } }, seconds: 2 })
   play(fx, at, { parent: ctx.pawn.entity })                  // rides the hero
   play(fx, from, { follow: { 1: target.entity } })           // CP1 tracks a unit
   ```
   `play` returns `{ object, move, remove }`. Remove looping effects
   yourself, in the spell's `end`, `died` or `dispose`.
6. **Tell the user to restart** with `.\play.ps1`. New particles need precache
   and the mount.

## Control point patterns

| Pattern | Examples |
|---|---|
| CP1.x = radius | thunder clap, waning rift, rot, cinder brew aoe, freezing field snow |
| CP1 = target point | teleport_end, cinder_brew_cast, force_of_nature_cast, freezing field explosion |
| CP1 = (radius, 2, radius) | maiden_crystal_nova |
| CP1 follows a unit | maiden_frostbite (MoveToHitbox), wrath_of_nature_impact, dreamcoil_tether (CP1 + CP2) |
| CP0 only | furion_sprout, puck_dreamcoil, pudge_dismember |
| self-steering projectile: attracts to CP1 (Furion and Puck: CP4) at speed CP2.x, CP9 = hand | `*_base_attack`, puck_illusory_orb, pudge_meathook |
| flies itself: CP1 = **velocity**, hugs the ground (what Dota's linear projectiles draw) | invoker_tornado, invoker_chaos_meteor, invoker_deafening_blast |
| flies from CP0 to CP1 in CP2.x seconds | invoker_chaos_meteor_fly |
| runs along a line from CP0 to CP1 | invoker_ice_wall, invoker_ice_wall_b |
| flies to CP1 and stays there | invoker_quas_orb (CP1 anchored to a marker pinned on `attach_orb1`) |
| the finish is the end cap: remove it to play it | invoker_emp (the burst), invoker_chaos_meteor (crumbles), attack orbs |

**Particles that fly themselves** (`C_INIT_VelocityFromCP` in `cpinfo.mjs`):
set CP1 to the velocity once and never move them. Run the same straight path
on the server for the hits (`floorAt` for the height) and remove the particle
where the server's run ends. Tornado, Chaos Meteor's roll and Deafening Blast
do this.

**A debuff's look on each unit:** `new Marks(particle)` (`core/dotafx.ts`).
`mark(entity, position, until)` shows it and returns true the first time (the
moment for its sound); `sweep(now)` each tick and `clear()` at the end remove
them. Chaos Meteor's burn, Ice Wall's and Ghost Walk's frost use it.

**How Dota drives a particle** is the best guide to its control points: the
ability's code sets CP0 to a position or unit and CP1 to a radius, a target
or a velocity. `cpinfo.mjs` confirms it. NOTES.md, "Invoker's Dota effects",
lists a whole hero's worth.

**Steered projectiles** need a target to chase. `core/projectile.ts` with
`steer` leads an invisible marker (`marker()` in core/effects.ts) ahead of the
shot and anchors CP1/CP4 to it. Illusory Orb and Meat Hook do the same by
hand. The impact is usually the end-cap child, so remove the particle on hit.

## When it goes wrong

Check `Deadlock/game/citadel/console.log` first: grep it for `Failed loading
resource`. The client log names missing models and materials; the server log
doesn't.

- **Black lines or geometry.** A material didn't compile, often
  `projected_dota.vfx`. `particles.mjs` converts those to
  `projected_decals.vfx`; re-run it and look for `FAILED`.
- **A red ERROR model.** The particle draws a model that isn't compiled.
  `particles.mjs` builds every `models/...vmdl` the particles name. Look for
  `model ...` or `FAILED ...` in its output.
- **Shows for a frame, or never.** Look for `m_flDuration` or
  `m_flOpStrength` in `cpinfo.mjs` and set those CPs (the meat hook needs
  CP3.x = lifetime, CP4.x = 1).

- **`behavior version 4 is not supported`.** The script fixes this. If a
  copy slipped through, re-run with `--force`.
- **`MISSING ..._color_tga_<hash>.vtex: the decompiler gave nothing`.**
  Pre-baked textures can't be exported. The particle still compiles; that
  sprite draws blank.
- **Deadlock's own textures look wrong after an export.** Something shadowed
  Deadlock's `materials/particle/*`. The exporter skips paths Deadlock's pak
  already has (`deadlock x`). Delete the shadowing files from
  `~/modlock-tools/content/citadel_addons/invoker/`.
- **Nothing shows in game.**
  - Was the game restarted since compiling?
  - Is it in `compiledParticles`?
  - Are the control points right? A radius left at 0 draws nothing.
- **Never commit or publish** the exported files. They're Valve's, and they
  live outside the repo. `core/particles.gen.ts` (paths only) is fine.

See NOTES.md, "Dota particles".
