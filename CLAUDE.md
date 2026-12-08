# Invoker in Deadlock

A TypeScript Modlock mod (v0.1.116) that turns Deadlock into a place to play
Dota heroes: Invoker now, and about ten more planned. Read `NOTES.md` for what
has been learned and `ADDING_A_HERO.md` for how heroes are built.

## Rules

- **Valve owns the Dota assets.** Never commit, publish or upload anything
  under `~/modlock-tools/content|game/citadel_addons/invoker/` or the
  mounted `invoker_local`. The repo holds scripts and code only.
  `core/models.gen.ts` (names and paths only) is fine.
- **The user may be playing.** Their `modlock dev` session hot-reloads every
  saved `.ts` file. Check the live-session skill before running the
  self-test, a second dev session, or mounting.
- **Don't commit unless the user asks.**
- **Other Claude sessions may be at work here.** If the session start names
  you an agent on the Oracle Command board, follow the `oracle-command` skill:
  hold shared files (main.ts, heroes/index.ts, the .gen.ts files) and `@modlock-dev`.
- **Keys are Deadlock's defaults** (Ability 1-4, Item 1-4, Fire). The mod
  can't read rebinds.
- **Type-check after edits** with `modlock build`.
- **The user is on Linux (CachyOS)**; Windows paths and PowerShell are out.
  Scripts get paths from `scripts/platform.mjs`; Valve's compiler runs
  through Proton (NOTES.md, "Linux").
- **New models and particles need a `modlock dev` restart** (precache). Say so
  to the user.
- **Keep the docs current** (the `project-docs` skill): procedures and
  pitfalls in the skill for that task, facts and breakages in `NOTES.md`.
- **Dota's own assets first.** Spells use Dota's particles (`dotaFx`,
  `dotaOnly`), models and sounds (`dotaSound`); Deadlock's are the fallback.
  Invoker is the worked example (`heroes/invoker/fx.ts`).
- **Every Dota hero model is playable.** `assets/build.mjs <hero>` scaffolds
  `heroes/<hero>/` from Dota's data, and `/hero <id>` switches. Use it for
  every hero the user asks for.

## Map

| Path | What |
|---|---|
| `main.ts` | lifecycle, seats, commands (`/help`) |
| `heroes/` | `hero.ts` contract; `index.ts` registry; `simple.tsx` data-driven heroes (every folder but `invoker/`, which is hand-written) |
| `core/` | aim/floor, look (player model), puppet (NPC and summon models), targeting, status, effects, homing (chasing projectiles), control (Tab swaps into your copies: Meepo's clones, Tempest Double), `models.gen.ts` |
| `core/attack.ts`, `heroes/attacks.gen.ts`, `scripts/attacks.mjs` | Dota auto attacks (melee swings, steered projectiles) from Dota's hero files |
| `core/dotafx.ts`, `core/particles.gen.ts`, `scripts/particles.mjs`, `scripts/cpinfo.mjs` | Dota particles: export, compile, control points, `dotaFx` with a Deadlock fallback, `dotaOnly`, `Marks` (debuff looks) |
| `heroes/simple.tsx`, `heroes/common.ts` | simple heroes' runtime (channels, toggles, passives, recasts, model swap) and spell helpers |
| `core/dotasound.ts`, `core/sounds.gen.ts`, `scripts/dotasounds.mjs` | Dota spell and attack sounds: find, convert, `dotaSound` with a Deadlock fallback, `loopSound` |
| `scripts/sounds.mjs` | check and search sound event names (Deadlock's and the mod's Dota ones) |
| `scripts/voice.mjs`, `core/voice.gen.ts`, `core/voice.ts` | Dota voice lines: NPC greetings, and what a played hero says (`speak`: ability call-outs, kill, death, respawn) |
| `mobs/` | unit AI, kinds, spawner (off by default: `/mobs N`); `roshan.ts` Roshan in the Mid Boss pit and the Aegis (`/roshan`) |
| `world/npcs.ts`, `world/lineup.ts` | the standing heroes: the lineup at mid (R talks, hold R plays that hero), where the player starts (`/mid`) |
| `cinema/` | `/cinema`: clips (stage, cast, beats) played on a free camera, `lines.json` voice lines (built by `voice.mjs`), letterbox overlay; `/cinema epic` (2v2) and `/cinema 10` (5v5) staged battles on the mid bridge (`epic.ts`, `battle.ts`, `moves.ts`); `/cinema photo` (`/photo`) the group photo (`photo.ts`); `/cinema roshan` Invoker and friends against Roshan (`roshan.ts`) |
| `bots/` | AI heroes playing their real kits: `hero.ts` (the brain), `rematch.ts` (`/rematch`: the cinema battles fought for real), `enemies.ts` (`/enemies`, `/allies`) |
| `items/` | Dota items on the free item keys (`/buy`): Blink, BKB, Force, Eul's, Shiva's, Scythe, Dagon, Refresher |
| `core/hits.ts` | `dealDamage` and hit filters (the Aegis, rematch toughness, BKB): the mod's own damage never reaches `onDamage` |
| `test/selftest.ts`, `scripts/selftest.mjs` | headless bot test: Invoker's combos, then every other hero |
| `hud/` | HUD pieces; `icons.ts` + generated `icons.gen.ts` (Dota icons) |
| `scripts/icons.mjs` | compiles Dota ability icons into `content/images/` (never a web URL as an image src: the host refuses the whole HUD) |
| `assets/`, `tools/dota-export/`, `scripts/catalog.mjs`, `scripts/mount.mjs` | the Dota model pipeline |
| `scripts/new-hero.mjs` | hero scaffold |
| `scripts/platform.mjs`, `assets/build.mjs`, `play.sh` | paths on Windows and Linux, the compiler through Proton; the model build; play |
| `release/`, `scripts/release.mjs` | the player downloads: `setup.ps1` (Windows) and `setup.sh` (Linux) build the Dota files on the player's PC (NOTES.md, Releases) |

## Skills (`.claude/skills/`)

- `live-session`
- `selftest`
- `import-dota-model`
- `add-hero`
- `add-spell`
- `borrow-deadlock-effect`
- `npcs-and-summons`
- `modlock-api-lookup`
- `port-dota-ability`: map a Dota mechanic before writing it
- `hero-runtime`: channels, toggles, passives, recasts, transforms
- `dota-particles`: Dota's own effects, control points
- `auto-attacks`: melee swings, Dota projectiles
- `dota-hero-data`: npc files, sequences, icon names
- `dota-sounds`: Dota's own spell and attack sounds
- `deadlock-sounds`: find and check Deadlock sound names (the fallbacks)
- `debug-in-game`: what the user sees in their live game
- `status-effects`: stuns, slows, taunts, haste, dispels, debuff looks
- `polish-hero`: the checklist that makes a hero as finished as the others
- `cinema`: clips, shots, showcases, epic battles, each hero's battle kit
- `ai-heroes`: AI heroes, the rematch, /enemies, Dota items, their headless tests
- `oracle-command`: working with other Claude sessions through Oracle Command (`~/OracleCommand`): claims, messages, what collides in this mod, splitting a mission
- `project-docs`: where something learned belongs (skill, NOTES, CLAUDE.md, memory)
