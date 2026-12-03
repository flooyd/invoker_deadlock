---
name: modlock-api-lookup
description: Find how a Modlock (Deadlock modding) API works — entities, damage, modifiers, inputs, traces, HUD, precache — from the typings, docs, sources and this project's notes. Use before guessing at any modlock call or when a call misbehaves.
---

# Looking up the Modlock API

The project is built on Modlock v0.1.116 (`modlock version`). Check these
sources in this order:

1. **`NOTES.md`, "API facts learned the hard way".** Facts that cost a
   debugging session each, such as:
   - `ground()` inside bodies returns nothing;
   - bots read `hero` 0 and their teleport angles don't stick;
   - precache runs only at start;
   - one key press can arrive as two `onInput` presses.
2. **Typings, with doc comments:** `node_modules/modlock/*.d.ts`. Most calls
   are in `host.gen.d.ts`, which includes Player, Pawn, Npc, `createModel`,
   `trace`, `fireInput`, `holdModifierState`, `selectHero` and `damage`.
   Grep there first:
   ```bash
   grep -n "functionName" node_modules/modlock/*.d.ts
   ```
   `node_modules/modlock/kit/*.d.ts` has ready-made pieces (`puppet`,
   `racegate`, `bystander`).
3. **Docs:** `~/src-ext/modlock/docs/content/`:
   - `guides/`: entities, damage, input, camera, world, testing, reloads,
     abilities;
   - `internals/`: entity-calls, entity-schema;
   - `performance/`.
4. **Sources:** `~/src-ext/modlock/`:
   - `js/src/` holds the TypeScript library (`heroes.ts` lists stock hero
     names; `kit/` holds puppet and racegate);
   - `src/` is the C++ host, for example
     `src/render/world_effect_game_factory.cc` for what `createModel` spawns.
5. **Game data dumps:** `~/src-ext/modlock/data/dump/`:
   - `survey.json` lists which NPC class/unit pairs spawn alive outside a
     match;
   - `entities.json` and `schemas.json` list entity classes and fields, for
     `writeField` and `fireInput` input names;
   - `console.json` lists convars.
6. **Compiled assets:**
   `modlock kv3 [--archive pak01_dir.vpk] <file>_c [--block ASEQ|DATA|RERL]`
   prints any resource as JSON. `modlock vpk list` lists a pak.

## Testing a call

Don't guess and ship. Either log the call's result in the self-test (selftest
skill) or ask the user to try a `/command` in game. When the result was
surprising, add one line to NOTES.md, under "API facts" or the relevant
section.
