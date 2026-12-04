---
name: polish-hero
description: The full-polish checklist that takes a scaffolded or rough hero to the standard of the finished ones — Dota's numbers, Dota particles and sounds on every spell, voice lines, auto attack, icons, mid lineup spot, cinema kit, tests and notes. Use when the user asks for a hero "with as much polish as the others", a polish pass, or to make a hero look, sound and play like Dota.
---

# Polishing a hero

The user's bar: abilities must **look and work like Dota** (port-dota-ability),
with Dota's own particles, sounds and voice. A scaffold from
`assets/build.ps1 <hero>` has the real kit's names and numbers but
placeholder effects; this list takes it the rest of the way. The batches
of six (Abaddon to Beastmaster, then Bloodseeker to Chen; NOTES.md,
2026-12-02) are the most recent worked examples, built the same way: one
`build.ps1` for all six, then each kit, then steps 3-12 once for the batch; Invoker, Juggernaut and Ancient Apparition are
signed off by the user, so leave them out of polish passes unless asked.

## Checklist

1. **Numbers.** Dota's top level (level 4 spells, level 3 ultimate) from
   the hero's npc file (`dota-hero-data`). Write the Dota numbers in each
   spell's header comment, and say what differs and why (no mana, a
   shooter's pace).
2. **Mechanics.** Map each ability (`port-dota-ability`) and build it with
   `hero-runtime` (channels, toggles, passives, recasts) and `status-effects`
   (stuns, taunts, dispels). Every damage is `hurt(..., 'Label')`.
3. **Particles.** Every visible part plays the Dota particle (`dotaFx` with
   a Deadlock fallback, or `dotaOnly` for extras), with its control points
   from `scripts/cpinfo.mjs` (`dota-particles`). Debuffs on units use
   `Marks`. Then `node scripts/particles.mjs --code` and check that nothing
   prints NOT COMPILED. Props the code places (Lion's frog) are built by
   the same command.
4. **Sounds.** `dotaSound(name, fallback)` on casts, impacts and loops
   (`repeatSound` for Dota loops), the names from the hero's soundevents
   (`node scripts/dotasounds.mjs --find <hero>`, `dota-sounds`). Then
   `node scripts/dotasounds.mjs` compiles every `dotaSound` named in the
   code, and `node scripts/sounds.mjs` must report 0 missing.
5. **Auto attack.** `attack: dotaAttack('<hero>', { anims })` in the hero,
   and its Dota swing and hit sounds in `attackSounds` in `core/attack.ts`
   (`auto-attacks`).
   When the build skipped a hero's attack (`attacks: no
   npc_dota_hero_<x>.txt`), its folder name isn't Dota's hero name: map it
   in `npcName` (scripts/attacks.mjs) and `voName` (scripts/voice.mjs).
6. **Voice.** `node scripts/voice.mjs` builds the hero's greetings and
   ability, kill, death and respawn lines. Check each spell finds its group
   (`abilityGroup` in `core/voice.ts`); Dota's old names go in `renamed`
   (`'necrolyte/death_pulse': 'ability_tox'`). Some heroes have no lines
   (Marci). Check icon names against `hud/icons.gen.ts`: the scaffold's
   names are the compiled ones (`beastmaster_summon_razorback`, not
   `..._call_of_the_wild_boar`).
7. **Icons.** `icon: dotaIcon('<dota ability name>')` on every spell, compiled
   by `scripts/icons.mjs` (never a web URL).
8. **Lineup.** Add the hero to `ours` (Radiant) or `theirs` (Dire) in
   `world/lineup.ts`, on its Dota side (`"Team"` in its npc file: Good is
   ours) unless the user says otherwise. Sides fill rows of nine; keep them
   even. A third row needs `behind` moved back so the player stands behind
   it.
9. **Cinema.** Add its battle kit to `kits` in `cinema/moves.ts` (two spells
   and a finisher, from the real spells) and its face height to
   `faceHeights` in `cinema/showcase.ts` (`cinema` skill).
10. **Shared pieces.** A mechanic other heroes will want (taunt, haste,
    cleanse, `vitals`, `alliedHeroes`) goes in `core/` or `heroes/common.ts`,
    not in the spell. Add a row per spell to the table in
    `ADDING_A_HERO.md`.
11. **Test.** `modlock build`, then the self-test (`selftest`, after
    `live-session`): `model yes`, every damaging part with hits, no
    `NO DAMAGE`, no `MISSING`. A spell whose second press does the work needs
    a `recasts` entry. Then `cinematest` (`cinema`): the rehearsal shows the
    hero's `errors 0`.
12. **AI.** `simpleHero` gives the hero an AI kit by itself; a hand-written
    hero sets `ai` (`heroes/hero.ts`, Invoker's is the example). Check it
    with `rematchtest` or `/enemies <hero>` in game (`ai-heroes`).
13. **Write it down.** A NOTES.md section for the hero (what each spell does,
    approximations, new core pieces, what's unverified), and the memory line.

## Telling the user

- New models, particles, sounds or icons need `.\play.ps1` restarted
  (precache, mount). Always say so.
- List what the self-test can't show (particle size and look, a model riding
  a unit, how a teleport or root feels) and ask them to look.
- Name the approximations plainly (no mana, ranged where Dota is melee).
- Don't commit unless asked.
