---
name: selftest
description: Run the mod's headless self-test (a bot plays every hero with no game open) and read its results. Use after changing spells, mobs, models, targeting or anything in core/, and before telling the user something works.
---

# Self-test

A bot plays Invoker, then every other hero, with no game open.

```
node scripts/selftest.mjs          # interesting lines only
node scripts/selftest.mjs --all    # every log line
```

It runs `modlock dev --json --no-game --watch=false -- selftest`, then
`test/selftest.ts` runs these steps:

1. A bot joins and gets Invoker's look. It logs `look attached`, `parented`,
   and `[npcs] placed N of N` (one standing NPC per registered hero).
2. It spawns each mob kind in front of the bot and runs a floor check
   (`floorAt` against `ground()` under a mob).
3. It casts every Invoker combo in turn. Each `cast` line ends with `| mobs
   kind:health`, so you can see damage land.
4. It runs a Chaos Meteor path check against a fresh brute, then dumps every
   unit (`model yes` or `model MISSING` for units with a `look`), the AI
   report, and Invoker's damage tally (`[selftest] dmg <source>: N hits on U
   units, D dmg`).
5. **Every other hero in `heroes/index.ts`, 6 s each, on the same bot.** It
   heals the bot, swaps the look, spawns a brute (130 away for melee heroes,
   300 for ranged), fires two auto attacks, casts a fifth spell (Item 4) if
   the hero has one, casts 1-4, and presses the keys in `recasts` (in
   `test/selftest.ts`) again after that key's delay. It ends each hero with
   `[selftest] hero <id> model yes|MISSING|stock`, a `summons` line and
   `[selftest] dmg <id> ...` lines (or `NO DAMAGE`).

The run ends with `[selftest] done`. It takes about 2.5 minutes with 15 heroes,
and each hero adds 6 s. The wrapper closes stdin when it sees `done`, or
after `limitSeconds` (540 s since 39 heroes, in `scripts/selftest.mjs`),
and kills the process 15 s after that. Raise it as batches of heroes are
added (about 6 s a hero).

## Before running

**Follow the `live-session` skill first.** If the user's own `modlock dev`
is running, don't run the self-test: tell them, or wait. Two dev sessions
fight over port 4320 and the `// MODLOCK DEV` gameinfo block.

New models or particles need the mount to be current (`node
scripts/mount.mjs status`). The self-test does a fresh `onStart`, so it
precaches them.

## After running

**Check that no self-test server outlived the run.** Back-to-back runs
(2026-12-01) left an orphaned `modlock-host.exe` whose command line ends in
`-- selftest`. It holds `invoker_local` open, so the user's `.\play.ps1`
then failed with "mount failed: is Deadlock still open?". Find it with
`Get-CimInstance Win32_Process -Filter "Name='modlock-host.exe'"` and stop
only the one with `-- selftest` in its `CommandLine`, by PID.

## Reading results

- A line with `0 hits` for a spell part means it is broken. Common causes:
  - `ground()` used instead of `floorAt` under bodies;
  - the wrong team passed to `inRadius`;
  - `hurt` missing its source label.
- `ticker failed`, `error`, `refused` and `panic` lines are always printed.
- `[spawner] recycled ... stuck` means a mob couldn't step: blocked by a
  wall, or by the floor.
- `[selftest] dmg <id> NO DAMAGE` for a hero means none of its attacks or
  spells hurt anything. Check the brute line above it (`REFUSED`?) before
  blaming the spells.
- A spell whose second press does the work (a release, a throw) needs its
  key and a delay in `recasts`, or the self-test never sees it deal damage.
  Pick the delay so the effect lands on the brute (Ice Blast: 0.2 s).
- The brute (`npc_super_neutral`) staying at full health is a known open
  issue (NOTES.md, "Damage audit"), not a new break.

## The cinema test

A separate headless run checks the films: `modlock dev --no-game --
cinematest`. It plays DOTALOCK, Earth Spirit's showcase and an epic battle
on a bot (each must end by itself), then `cinema/rehearsal.ts` makes every
hero cast its battle moves at a Pudge (`[rehearsal] <hero> errors 0,
finisher felled the foe`). The same live-session rules apply. See `cinema`.

## Extending

Add a step in `plan()` in `test/selftest.ts` with `at(seconds, () => ...)`.
Log with the `[selftest]` prefix so the wrapper's filter keeps it; that
filter is `interesting` in `scripts/selftest.mjs`, so add new log prefixes
there too. Use `ctx(t)` for a HeroContext (it is undefined if the bot is
dead), and `c.aim(range)`, which aims along the measured open yaw.
