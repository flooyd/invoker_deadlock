---
name: import-dota-model
description: Bring a Dota 2 hero, summon or prop model into the mod (export, merge parts, convert materials, compile, mount, catalogue) and verify it. Use when the user adds exported Dota files or asks for a new hero/NPC model.
---

# Importing a Dota model

No manual export is needed. `build.ps1` decompiles a missing hero straight
from Dota's pak with `tools/dota-export export-model`, which runs the same
`FileExtract` step as Source 2 Viewer's "Decompile & export". It also
converts the materials from the pak.

- **Names.** Heroes go by Dota's model folder (`furion`, `nevermore`, `zuus`,
  `rattletrap`). Common names map through `$aliases` in `build.ps1`; add to it
  when a name misses. `tools\dota-export\bin\dota-export.exe list
  models/heroes/` lists every folder.
- **Location.** The export lands in
  `~/modlock-tools/content/citadel_addons/invoker/models/heroes/<hero>/`.
  - A hand export from Source 2 Viewer (the user has it at
    `~/Downloads/Source2Viewer.exe`, v21.2) into that folder also works and
    is kept.
  - If files end up under `game/`, move the `.vmdl`/`.dmx` files to
    `content/`: `game/` is the compiler's output.
- **Version.** `export-model` uses ValveResourceFormat 20.1, because 21.x
  needs .NET 11. Its `.vmdl` writes lean blends as plain delta `AnimFile`s
  without `poseParam`, so `prepare_hero.py` also strips lean layers by name.

- **Not a hero** (lane creeps, couriers): add the folder to `$otherFolders`
  in `build.ps1` (name -> Dota folder, e.g. `creep_2021_radiant` ->
  `models/creeps/lane_creeps/creep_2021_radiant`). It builds the same way,
  isn't scaffolded as a hero, and needs its parent folder listed in
  `modelDirs` in `scripts/catalog.mjs` (and `scripts/release.ps1`).

**Never commit or publish these files.** Valve owns them.

## Build

```powershell
.\assets\build.ps1 <hero>            # export if missing + prepare + compile + catalogue + mount
.\assets\build.ps1 <hero> -NoMount   # while Deadlock is open (live-session skill); play.ps1 mounts at next start
.\assets\build.ps1 <hero> -Export    # re-export from Dota (replaces the exported .vmdl/.dmx)
```

Check three things in the output:

- **`<base>_full.vmdl:` line.** The parts should be body pieces (head, wings,
  weapon). The stripped layers should be only lean layers (`turns`,
  `*_to_run_pose`).
  - If a unit (a summon with its own animations) landed in parts, or a body
    part landed in props, fix the classifier in `assets/prepare_hero.py`. A
    part has no animations and shares bones with the base.
  - A model named after the hero that is really its own unit or prop
    (`witchdoctor_ward`, Death Ward) is merged as a part by the name rule:
    add it to `SEPARATE` in `prepare_hero.py` and build again. Do it
    before the first import for a hero with summons: list the folder with
    `tools/dota-export/bin/dota-export.exe list models/heroes/<hero>/`
    (`beastmaster_beast` and `beastmaster_bird` went in this way).
  - A second skin in the same folder (Centaur's `diretide_*` set,
    `broodmother_original`) merges on top of the default parts unless the
    `variant` regex in `prepare_hero.py` names it. List the folder first;
    `diretide` and `_original` are in it now.
  - A folder whose name differs from Dota's hero name (`blood_seeker` for
    `bloodseeker`) becomes the hero id; `scripts/attacks.mjs` (`npcName`)
    and `scripts/voice.mjs` (`voName`) need the mapping, or the build prints
    `attacks: no npc_dota_hero_<folder>.txt` and the hero has no voice.
  - A one-bone item whose bone isn't on the hero's skeleton
    (`batrider_weapon`) lands in props and is missing from the body. It
    isn't solved yet (NOTES.md, Batrider).
- **`wrote materials/...`.** One line per converted material. `MISSING` means
  the material is not in the pak.
- **Compile warnings.** `_vmorf.vtex`, `MorphRule Conflict` and an unknown
  hitbox bone are harmless. `FAILED` is not.

## Verify

```bash
M="$LOCALAPPDATA/Programs/modlock/modlock.exe"
G=~/modlock-tools/game/citadel_addons/invoker
"$M" kv3 --block ASEQ $G/models/heroes/<hero>/<hero>_full.vmdl_c   # run sequences' m_autoLayerArray must be empty (no tilt)
ls $G/materials/models/heroes/<hero>/*.vmat_c                        # every material compiled
```

Then look at the new entry in `core/models.gen.ts`. It has `resource` and
guessed `idle`, `run`, `attack`, `death` and `spawn` sequences.

- If a guess is wrong (a statue pose, an injured variant), override it where
  the model is used: `dotaPuppet('x', { idle: '...' })` or
  `dotaLook('x', {...})`. The user can try names in game with `/anim <name>`.
- Don't hand-edit the generated file. Improve the `pick` rules in
  `scripts/catalog.mjs` instead.

The model only loads after `modlock dev` restarts, because precache runs at
start. Tell the user.

## Using it

- As a player hero: add-hero skill (`simpleHero({ model: '<name>' })`).
- As a standing NPC or summon: npcs-and-summons skill.

## When something's off

- **Black or untextured in game.** The material is missing or at the wrong
  path. Check that the compiled vmat exists at the path the dmx names. Run
  `tools/dota-export/bin/dota-export.exe material <path>.vmat_c` to see the
  Dota original.
- **The whole model glows or looks wet.** The selfillum or rim threshold is
  wrong. Adjust `Program.cs`, then rerun with `-ForceMaterials`.
- **Leans or tilts while running.** A pose-driven layer survived. Check
  `strip_pose_layers`.
- **Wrong size.** Dota models are about 2.5 times Deadlock's, so use
  `dotaScale` = 0.4.
