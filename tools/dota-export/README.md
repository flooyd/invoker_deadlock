# dota-export

Reads Dota 2's materials and textures straight from its `pak01_dir.vpk`, using
ValveResourceFormat, and writes Deadlock `pbr.vfx` materials. Source 2 Viewer
exports a hero's models but leaves its materials in Dota's `hero.vfx`, which
Deadlock doesn't have.

```
dotnet build -c Release -o bin          (assets/build.ps1 does this once)
bin/dota-export.exe list materials/models/heroes/puck/
bin/dota-export.exe material materials/models/heroes/puck/puck_base_color.vmat_c
bin/dota-export.exe convert <content root> [--force] materials/models/heroes/puck/puck_base_color.vmat ...
bin/dota-export.exe export-model <content root> [--force] models/heroes/furion/ ...
bin/dota-export.exe stats <png>...
bin/dota-export.exe sequences models/heroes/lion/lion.vmdl   each animation: name, frames, fps, seconds
```

`export-model` decompiles every `.vmdl_c` directly in a folder, or the named
ones, with ValveResourceFormat's `FileExtract`. This is the "Decompile &
export" of Source 2 Viewer, giving a `.vmdl` plus mesh and animation `.dmx`
files at their pak paths under the content root. It keeps models that already
exist unless you pass `--force`.

Compared with Source 2 Viewer 21.2, the 20.1 output has no `morph_weights` or
`AnimBindPose`. It also writes the `turns` lean as a delta `AnimFile` instead
of a pose blend. Both compile, and `prepare_hero.py` strips the lean either
way.

`convert` writes `<content root>/materials/.../x.vmat` and its PNGs. It keeps
an existing vmat unless you pass `--force`, and exits 2 if a material is
missing from the pak. Set `DOTA_VPK` to read a pak other than the Steam
default.

The channel mapping was measured against the hand-made Invoker materials, and
`roughness` matches them to within 0.3/255 RMS:

| Deadlock texture | From Dota |
|---|---|
| color | `g_tColor` RGB |
| normal | `g_tNormal` RGB, alpha made opaque |
| metal | `g_tMasks1` B |
| selfillum | `g_tMasks1` A, enabled only if at least 0.5% of pixels are above 32 |
| rim | `g_tMasks2` G, enabled only if at least 0.5% of pixels are above 8 |
| rough | 255·(1 − 0.5·√(Masks2 R)·(0.5 + 0.5·Masks2 A)) |
| trans | `g_tColor` A, when the Dota material alpha-tests or is translucent and the alpha has holes |

Materials for effect models (`global_lit_simple.vfx`, such as Brewmaster's
`*_effectmodel`) get color only.

Pinned versions: ValveResourceFormat 20.1.7467 (21.x needs .NET 11) and
SkiaSharp.NativeAssets.Win32 4.151.1, which must match SkiaSharp's managed
version.
