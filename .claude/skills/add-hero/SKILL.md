---
name: add-hero
description: Add a new playable hero (a Dota hero recreated on a Deadlock base hero) — scaffold, wire abilities to keys, model, test. Use when the user asks for a new hero or to port a Dota hero's kit.
---

# Adding a playable hero

`ADDING_A_HERO.md` is the full guide. The steps:

0. **Usually one command does it all:** `node assets/build.mjs <hero> --no-mount`
   (without `--no-mount` when Deadlock is closed). It exports, builds the model,
   and scaffolds `heroes/<hero>/` from Dota's data with
   `new-hero.mjs <hero> --from-dota`: the real kit's names, numbers and icons,
   with placeholder effects. It also compiles the icons. Every hero gets this
   automatically; do it for each new hero the user asks for, then flesh out
   the spells (step 3) and run the self-test.
1. **Model.** If you want a model that isn't built yet, use the
   import-dota-model skill. A hero works without one and shows the base hero
   until then.
2. **Scaffold by hand** (no Dota model, or a custom kit). Run:
   ```
   node scripts/new-hero.mjs <id> "<Name>" --base hero_gigawatt --spells "Ability A,Ability B,Ability C,Ultimate"
   ```
   This writes:
   - `heroes/<id>/index.ts`, a `simpleHero` with the spells on Ability 1-4;
   - `heroes/<id>/spells/*.ts`, one placeholder per spell;
   - an entry in `heroes/index.ts`.

   It uses the model in `core/models.gen.ts` when `<id>` is listed there,
   or the entry whose `hero:` is `<id>` (Marci's is `marci_base`, after
   Dota's file name). Such a hero needs its attack animations named in
   `dotaAttack('<id>', { anims })`, since `dotaAttack` looks the model up by
   the id.
3. **Spells.** Write each one with the add-spell skill. Set `anim` to a
   sequence from `dotaModels.<id>.sequences`. Dota cast sequences are usually
   `cast_ability_N` or named after the ability.
   - Each spell's `icon: dotaIcon('<dota ability name>')` is its HUD picture.
     `scripts/icons.mjs` downloads it and compiles it into `content/images/`;
     the scaffold and `build.mjs` both run it. It shows after a `modlock dev`
     restart. Never use a web URL as an image src: the host refuses the whole
     HUD (NOTES.md, "Ability icons").
   - Look up a name by hand at
     `https://www.dota2.com/datafeed/abilitylist?language=english`
     (`name_loc` gives the internal `name`).
   - Check an icon with `curl -sI https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/abilities/<name>.png`.
4. **Base hero.** Choose it for feel: movement, gun and hitboxes come from
   it, so a melee hero may want a melee base. Stock hero names are in
   `~/src-ext/modlock/js/src/heroes.ts`. Particle folders use different
   internal names (see NOTES.md).
5. **Extras.** Passives, gun changes and debug commands go in
   `extra: { frame, outgoing, damaged, command }`. If the kit doesn't map one
   spell per key (toggles, combos, charges on the HUD), write a
   `HeroInstance` by hand instead, like `heroes/invoker/index.tsx`, following
   `heroes/hero.ts`.
6. **Check.** Run `modlock build`. In game:
   - `/hero <id>` switches to the hero;
   - `/<id> cast 1` casts spell 1 for free;
   - `/dmg` shows damage per spell part;
   - `/cooldowns on` enables cooldowns (they start off while tuning).

Keys stay at Deadlock's default binds (Ability 1-4, Item 1-4, Fire). The mod
can't read rebinds, so the HUD labels assume the defaults. Don't invent new
keys.

7. **Finish it.** A hero the user asked for is done only at the standard of
   the others: follow `polish-hero` (Dota numbers, particles, sounds, voice,
   attack sounds, lineup side, cinema battle kit, tests, NOTES).

When you add commands or new kinds of hero, update `/help` in `main.ts` and
the table in `ADDING_A_HERO.md`.

If the user's game is running, saving these files hot-reloads into it (see
the live-session skill).
