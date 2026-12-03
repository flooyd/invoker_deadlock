---
name: borrow-deadlock-effect
description: Find a Deadlock particle, model or sound to stand in for a Dota effect, make it draw at the right size, and precache it. Use when a spell needs a visual or an effect shows tiny/invisible/wrong.
---

# Borrowing a Deadlock effect

Dota's own particles are the first choice for a Dota spell (`dota-particles`).
A Deadlock asset is what `dotaFx(path, fallback)` plays when the Dota
particle didn't compile, and the stand-in when Dota has nothing that fits.
Invoker's spells (`heroes/invoker/fx.ts`) still use only Deadlock particles.

## Find one

- **Whole ability effects.** Ability vdata fields such as `m_ExplodeParticle`
  name whole effects, not sub-parts. Search the decompiled
  `scripts/abilities.vdata`:
  ```bash
  M="$LOCALAPPDATA/Programs/modlock/modlock.exe"
  "$M" kv3 --archive "C:/Program Files (x86)/Steam/steamapps/common/Deadlock/game/citadel/pak01_dir.vpk" scripts/abilities.vdata_c > abilities.json
  ```
  Do this in the scratchpad, then grep for `Particle`.
- **List everything:**
  `"$M" vpk list ".../game/citadel/pak01_dir.vpk" | grep particles/abilities/<hero>`.
  Particle folders use internal names: `pocket`, `kali`, `architect`,
  `engineer`, `gigawatt` (Seven), `inferno`, `kelvin`, `haze`, ...
- **Browse visually** with `modlock studio`.
- **Already in use.** `heroes/invoker/fx.ts` lists Invoker's, with what each
  looks like; the `dotaFx` fallbacks under `heroes/` are the rest.

## Make it draw

Most area particles draw at almost nothing unless the caller sets their size,
and the game sets it in ability code. Find which control point a particle
reads:

```bash
"$M" kv3 --archive ".../pak01_dir.vpk" particles/abilities/x/y.vpcf_c | grep -n "PF_TYPE_CONTROL_POINT_COMPONENT" -A4
```

Children particles count too, so check them as well. NOTES.md ("Effect
sizes") lists the known cases:

- most read CP1.x = radius, so use `sized(radius)`;
- some read CP2, so use `sized(r, 2)`;
- cones read CP2 = (length, half-width).

Stock particles carry their own colour, and most read no tint, so `color`
does nothing on them.

## Use it

```ts
const boom = declare('particles/abilities/inferno/inferno_afterburn_explode.vpcf')   // module level: precached in onStart
fx(boom, at, seconds, sized(radius))                                                    // seconds: a timer removes it
fx(aura, at, seconds, { parent: entity })                                               // follows an entity
```

- **Declare at module level.** `precache` only runs in `onStart`, so a newly
  declared path needs a `modlock dev` restart; a hot reload isn't enough.
  Tell the user.
- **Remove an effect one way only.** Give it a timer or call `remove()`
  yourself, not both. A second `remove()` logs "no object has that
  identifier".
- **Precache the owning hero.** An effect from another stock hero needs that
  hero in `precacheHeroes`.
- **Models work too**, as `declare('models/...vmdl')` with
  `createModel`. Chaos Meteor uses `boulder_03`.

Note new findings (sizes, looks) in NOTES.md so the next session doesn't
re-scan.
