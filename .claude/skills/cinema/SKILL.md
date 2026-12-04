---
name: cinema
description: Make or change in-game films with /cinema — clips (stage, cast, beats, camera shots, cues), hero showcases (/cinema <hero>), staged battles (/cinema epic) and each hero's battle moves — and test them headless. Use when the user wants a new clip, shot, camera move, intro, battle or cinematic, when a cinema shows the wrong thing, or after adding a hero (its showcase, battle kit and face height).
---

# The cinema

`/cinema [clip|hero|epic h1 h2 h3 h4|10|off] [here] [seconds]` plays a film on a
free camera while the player's hero is frozen and hidden. The user records
videos with it: the camera pre-rolls to the first shot and waits (`seconds`,
default per clip) so they can start recording. NOTES.md "Cinema" has the
history and the breakages.

| File | What |
|---|---|
| `cinema/clip.ts` | the data: `Clip`, `Beat`, `Cue`, `CastMember`, `Stagehand` |
| `cinema/director.ts` | plays a clip on the player's camera (`startCinema`, `stopCinema`, `cinemaFrame`) |
| `cinema/shot.ts`, `cinema/shots.ts` | poses and blends (`line`, `orbit`, `cut`); shared shots `portrait`, `wide`, layout `ellipse` |
| `cinema/stage.ts` | stages, `ring`, the floor survey |
| `cinema/overlay.tsx` | letterbox, name card, subtitles, title |
| `cinema/clips/dotalock.ts` | DOTALOCK: five heroes name themselves on the mid bridge (`bridge()` stage) |
| `cinema/showcase.ts` | `/cinema <hero>`: four beats on one hero, then the player becomes it; `faceHeights` |
| `cinema/epic.ts`, `battle.ts`, `moves.ts` | `/cinema epic` (2v2) and `/cinema 10` (5v5, random): introductions, then a staged battle of puppets on the mid bridge (`bridge()`) |
| `cinema/photo.ts` | `/cinema photo` (`/photo`, `/group photo`): every hero with a Dota model in pyramid rows on the bridge, posing in turn, one swaying shot, DOTALOCK across the top (`titlePlace: 'top'`) |
| `cinema/roshan.ts` | `/cinema roshan [heroes]`: Invoker (always, opens on the Linken's Sphere) and three more against Roshan in the Mid Boss pit, two Dire blinking in, the Aegis; Roshan is a `boss` fighter (`size`, `interval`, `stride`) |
| `cinema/rehearsal.ts` | headless: every hero's battle moves cast at a Pudge |
| `cinema/lines.json` | narration lines (`say` cues), built by `scripts/voice.mjs` |

## A clip is data

```ts
{ id, title, subtitle?, stage: () => Stage, cast: CastMember[], marks: (stage, cast) => Map<id, Mark>,
  beats: Beat[], preroll: { move, hold }, leave: Move, ends?: true, here?: true, titlePlace?: 'top',
  frame?: (hand) => void, end?: () => void }
```

- A **beat** is a shot, a `move` to it (`seconds`, `path` `orbit|line|cut`,
  `ease`), a `hold` (`Infinity` on a last beat that waits for `/cinema off`),
  and cues. Cue times count from when the camera arrives; negative ones fire
  during the move.
- **Cues:** `say` (a `lines.json` narration line, 2D), `voice` (a hero's own
  `VoiceLine` from `core/voice.gen.ts`, 3D from its model, with subtitle),
  `gesture` (a sequence once), `card` (name card), `title` (`true`/`false`,
  optional `text`/`subtitle` to show other words), `act` (code on the stage:
  gets a `Stagehand` with scene, puppets, now, `voice`).
- A **shot** is `(scene, held) => Pose`. Read positions from `scene.marks`
  every call, so shots follow whatever moves the marks (the battle does).
  `held` lets a shot drift: push in, dolly, orbit, crane up.
- Any animation's length: `dota-export.exe sequences <model.vmdl>` (above).
- `ends: true` flies home by itself after the last hold. A preroll with path
  `cut` opens straight on the first shot (showcases).
- New clips go in `cinema/clips/` and the `clips` list in `cinema/index.ts`;
  clips built per command (showcase, epic) get their own branch in
  `runCinema` in `main.ts` (and a line in `/help`).

## Shots that work

Shared: `portrait(who)` (face, slow push), `wide()` (stage from far and
high, circling). A whip pan is a short `orbit` move (0.5 s); a slam-in is
`line` with `ease: 'out'`.

**Picking a location.** The map's entity lump lists its landmarks and
Valve's own cameras: decompile it with
`DOTA_VPK=".../Deadlock/game/citadel/maps/dl_midtown.vpk" tools/dota-export/bin/dota-export.exe export <out> maps/dl_midtown/entities/default_ents.vents_c`
and read `classname`, `targetname`, `origin`, `angles`. Useful ones:
`npc_boss_tier3` (Patrons), `npc_boss_tier2` (Walkers), `npc_barrack_boss`
(shrines), `point_camera` named `intro_camera_*` (the match intro, framed
on the Patron) and `screenshot_camera_*` (Valve's vistas). NOTES.md "Map
landmarks" has the positions. Floors still come from `floorAt` at run time.
A spot that looks open in the data may not be: the Patron plaza put the
heroes behind buildings and a vehicle, and the user moved the battle back
to the bridge. Ask the user to look before settling on a new stage.

**The epic battle is one still camera** (`field(layout)` in epic.ts: high
off the bridge's side, looking down on the fight, built from the stage
so it never moves; `layouts` sets its distance per team size). The
user asked for it: cutting, orbiting and over-the-shoulder shots mid-fight
looked worse than one wide view, and low shots sank under the bridge. Battle
beats all use `field()` with a 0 s `cut`, so they only time the blows; only
the victory moves (`winners`). Keep it that way unless the user asks.

## The group photo (`/cinema photo`)

- Headless check: `modlock dev --no-game --watch=false -- cinematest photo`
  (stop it with a timeout; check no `modlock-host.exe` is left). It logs
  each hero's poses (`photo poses:`) and marks.
- Framing is `camera`, `sway` and `rows` at the top of `photo.ts`. The
  group is a wide strip, so the camera stays near (800) and aims high so
  the group sits under the title. Ask the user before big changes.
- Poses are the model's own sequences matching victory/taunt/loadout;
  `cosmetic` drops sets' versions (another weapon, an effigy). A pose that
  looks wrong in game: add its word to `cosmetic`.
- New heroes join it by themselves (every registered hero with a model),
  tallest at the back by `faceHeights`. Past about 30, `rowCounts` adds a row.

## The battle (`/cinema epic`)

Nothing in it is a game unit. `Battle` (battle.ts) drives the cast's
puppets: `walk`, `teleport`, `attack` (the hero's Dota attack sequences and
projectile), `cast(f, move, target, finisher)`, `hit` (jolt, `stun` loop,
`lift` arc, or a leap with `lift.land`), `stun`, `hex`, `fade`, `prop`
(a model on the stage, tinted, gone with the take: Death Ward, Tempest
Double), `kill` (death once, frozen at `deathSeconds`),
`victory`, `later`, `move` (per-frame movers), `carrier`/`point` (markers
for particles to follow), `bolt` (a steered Dota tracking particle). It
keeps `scene.marks` on each fighter. While `skirmish` is on, idle fighters
auto-attack on their own (melee walk in).

Team size comes from the hero count (4 → 2v2, 10 → 5v5): `slotsFor(n)`,
`stand` (lines facing each other, a wedge so the camera sees past the
front heroes), and the fight list in `epicClip` (one beat per pair for each
spell round, then one finisher per fallen foe).

**Every hero needs a kit in `cinema/moves.ts`** (`kits[heroId]`: two
`spells` and a `finisher`) or `/cinema epic` won't take it. Write a move
from the hero's real spell: same `dotaFx`/`dotaOnly` literal paths, same
control points, same `dotaSound` names, the spell's `anim`. `spell` is the
spell id (its voice line comes from `abilityGroup`), `lands` is when the
blow lands (a finisher's victim falls then), `close` walks the caster in
first, `loop` holds a looping anim. Also add the hero to `faceHeights` in
`showcase.ts` (an estimate is fine; say it's unmeasured).

## A boss in the battle

A fighter that isn't a hero (Roshan) sets `side: 'n'` (everyone's foe),
`boss: true` (others' moves can't walk, teleport, lift or hex it; stuns
hold it 0.5 s; its own steps use `battle.stride`), `size` (how much wider
than a hero: melee stand off that much more) and `interval`. Give it an
attack with `setAttackLook(id, ...)` before `new Battle` (prepareAttack
keeps the first look). Its spells are plain functions in its clip
(`cinema/roshan.ts`: bash, slam, grabAndThrow, revengeRoar). The pit's
ceiling is about 640 over its floor: keep eyes under ~400 there.

## Pitfalls (each was a real breakage)

- **Entities reach the client only near the hero, not the camera.** A take
  sets `sv_force_transmit_ents` and clears it after; keep that.
- **`hideHud` replaces the whole list,** and heroes re-hide their own parts;
  `keepHudHidden` in `main.ts` hides it all again during a take.
- **A one-shot animation returns to the idle loop.** A body must be frozen
  (`setPlaybackRate(entity, 0)`) just before its death animation ends, so a
  new hero needs its length in `deathSeconds` (battle.ts). Read it with
  `tools/dota-export/bin/dota-export.exe sequences models/heroes/<hero>/<hero>.vmdl`
  (name, frames, fps, seconds). A flat 2 s stood Lion and Crystal Maiden
  back up.
- **The mid bridge arches up toward its middle.** A low shot looking uphill,
  or a straight move across it, sank under the deck. The director's
  `clearOfFloor` now keeps every pose 28 units above the floor under the eye;
  keep shots from relying on going lower.
- **Puppets need the model resident** (`core/resident.ts`); a model added
  by a hot reload shows only after a restart.
- **A hot reload during a take loses it.** Type `/cinema` again.
- Lines are timed by `VoiceLine.seconds` (from the MP3's size); trailing
  silence makes beats feel long. `pickLine(lines, longest)` prefers short ones.
- **Centring in the HUD:** `verticalAlign`/`horizontalAlign` only place a
  child inside its parent; on a full-screen panel they do nothing, so the
  title block sat top-left (twice). Place a block with `x`/`y` percents
  plus a pixel `translate`, and give each line `horizontalAlign: 'center'`
  and `noWrap`. Title text is sized by its length (`titleSize`), one line,
  over a soft dark band.
- A bot can't change hero, so the showcase's hero switch isn't testable
  headless.

## Test

Follow `live-session` first (not while their `modlock dev` runs). Then
`modlock dev --no-game -- cinematest` (or `--json --watch=false`) and read
`build/server.log` or stdout for `[cinematest]`, `[cinema]` and
`[rehearsal]` lines: DOTALOCK's beats, the showcase and both epic takes (4 and 10)
"ended by itself", and each hero's `errors 0` and `finisher felled the
foe`. Any `[cinema] battle error` is a bug in a move. Looks, framing and
timing can only be judged in game: ask the user.
