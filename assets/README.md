# Assets

This folder holds scripts only. No Valve files belong here or in git.

```
node assets/build.mjs [hero ...] [--no-mount] [--force-materials] [--export] [--no-scaffold]
```

`build.mjs <hero>` exports a missing hero from Dota's pak itself
(`tools/dota-export export-model`). It accepts common names
(`natures_prophet` maps to `furion`). The input is each hero's export, in
`~/modlock-tools/content/citadel_addons/invoker/models/heroes/<hero>/`. See
`ADDING_A_HERO.md`. The compiled output lands in
`~/modlock-tools/game/citadel_addons/invoker/`, and `scripts/mount.mjs`
copies it to `Deadlock/game/citadel/invoker_local`.

- **`prepare_hero.py <models dir> <hero>`** runs for each hero and never
  edits the exported files. It does five things:
  - classifies the exported `.vmdl` files: base, parts, units and props;
  - writes `<base>_full.vmdl`, the base plus every part's meshes at each LOD.
    A part mesh that no LOD lists (Invoker's dress) goes into every LOD;
  - strips `AnimAddLayer`s that add a pose-parameter blend;
  - writes `<unit>_full.vmdl` only for a unit that needed stripping;
  - converts every material the meshes name with `tools/dota-export`, then
    writes `.prepared.json` (what to compile, and each model's sequences).
- **`build.mjs`** runs `prepare_hero.py`, then compiles with the Modlock Tools
  `resourcecompiler.exe`, which needs `-danger_mode_ignore_schema_mismatches`.
  Then it runs `scripts/catalog.mjs`, which writes `core/models.gen.ts`, and
  mounts. It builds `tools/dota-export` the first time.
- ModelDoc (`ModelDoc.cmd`) fails with an `assetrename.dll` entry point
  error. Everything goes through the resource compiler from the terminal.

Built so far:

| Hero | Base model | Parts | Units and props |
|---|---|---|---|
| invoker | `invoker` | bracer, cape, dress, hair, head, shoulder | `forge_spirit`, `invoker_ice_spike` |
| puck | `puck` | horns, tail, wings | none |
| brewmaster | `brewmaster` | back, barrel, bracer, shoulder, weapon | the four spirits, `earthspirit_end`, mug |
| furion (Nature's Prophet) | `furion` | beard, bracer, cape, horns, necklace, staff | `treant` (Nature's Call) |

Compile warnings that don't matter:

- `..._vmorf.vtex requested but is not in the system`: the morph texture is
  built at load.
- `MorphRule Conflict` on Invoker's head.
- `Unknown bone 'Object008'` hitboxes on the ice spike.

Invoker's sequences in use are `idle_anim`, `run_anim`, `cast` and `death2`,
plus the spell sequences `cold_snap`, `ghost_walk_anim`, `ice_wall`, `emp`,
`tornado`, `alacrity_anim`, `sun_strike`, `forge_spirit`, `chaos_meteor` and
`deafening_blast`. The plain `idle`, `run` and `alacrity` sequences are statue
poses. `/anim <name>` plays any sequence in game.

Size: Dota's Invoker stands about 250 units tall and Seven about 96, so
models draw at `dotaScale` = 0.4 (`/iscale` tunes it).
