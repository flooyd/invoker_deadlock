---
name: dota-hero-data
description: Read a Dota hero's real data — abilities, values, cooldowns, attack numbers, projectile, sequences, ability icon names — from Dota's pak files and the catalogue. Use when porting a hero's kit, choosing numbers for a spell, finding a cast animation or icon name, or when scripts/attacks.mjs or new-hero.mjs need fixing.
---

# Dota hero data

| What | Where | How |
|---|---|---|
| attack (melee/ranged, damage, BAT, attack point, range, projectile, speed) and attributes | `scripts/npc/heroes/npc_dota_hero_<x>.txt` in Dota's pak | `tools/dota-export` `cat <path>` prints raw bytes; `scripts/attacks.mjs` parses it |
| abilities, descriptions, values | Dota's datafeed (`herodata`, `herolist`) | `node scripts/new-hero.mjs <id> --from-dota` writes them as comments atop each placeholder spell |
| model sequences | `core/models.gen.ts` | `dotaModels.<name>.sequences`, `.attacks`, `.casts` (from ACT_DOTA_CAST_ABILITY_n and CHANNEL_ABILITY_n) |
| spell particles | Dota's pak, `particles/units/heroes/hero_<x>/` | list the folder with `tools/dota-export` (see its README), then `dota-particles` |
| ability icon names | the Dota ability name, as in `dotaIcon('pudge_meat_hook')` | `scripts/icons.mjs` downloads and compiles every icon the code names |

Things that differ from what you'd guess:

- **Internal names.**
  - Nature's Prophet is `furion`.
  - Nature's Call is `furion_force_of_nature`.
  - Arcane Aura's icon is `crystal_maiden_brilliance_aura`.
  - Meat Shield's icon is `pudge_flesh_heap`.
- **Hero vs model names.** The hero file uses the hero name (`crystal_maiden`);
  the Brewmaster spirits are catalogue models (`brewmaster_earthspirit`,
  `_firespirit`, `_windspirit`, `_voidspirit`).
- **Cast sequences don't always follow the ability order.**
  - Puck's Dream Coil is `cast5_coil_anim`.
  - Pudge's hook starts with `pudge_meathook_start_anim`.
  - Dismember has `_start` and `_mid_anim`.
  - Freezing Field is `freezing_field_anim_10s`.

  Grep the model's `sequences` for the ability name.
- **Cosmetic variants.** `prepare_hero.py` and `catalog.mjs` push arcana,
  persona and set models aside (the `variant` regex and penalty scoring). If
  a picked idle or run looks like a cosmetic, extend those lists.

## Numbers in this mod

Dota numbers are the starting point, scaled for a shooter:

- Ranges and radii stay close to Dota's (units match).
- Cooldowns are shortened, about 0.5-0.8×.
- There is no mana: mana effects become cooldown effects (Arcane Aura).
- Attack pace is covered in the `auto-attacks` skill.
