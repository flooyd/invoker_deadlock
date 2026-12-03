<div align="center">

<h1>DOTALOCK</h1>

<p><b>Play Dota 2 heroes in Deadlock, with their real kits, models, effects, sounds and voices.</b></p>

<p>
<a href="https://github.com/paralin/modlock"><img alt="Powered by Modlock" src="https://img.shields.io/badge/Powered_by-Modlock-2b2b2b?style=for-the-badge"></a>
<a href="https://claude.com/claude-code"><img alt="Built with Claude" src="https://img.shields.io/badge/Built_with-Claude-D97757?style=for-the-badge&logo=claude&logoColor=white"></a>
</p>

<p>
<img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white">
<img alt="Windows" src="https://img.shields.io/badge/Windows-0078D6?style=flat-square&logo=windows&logoColor=white">
<img alt="31 heroes" src="https://img.shields.io/badge/heroes-31-8a2be2?style=flat-square">
</p>

<img src="docs/screenshots/lineup.jpg" alt="Puck in Deadlock, with a lineup of Dota heroes standing behind" width="100%">

</div>

## What it is

DOTALOCK is a custom game mode for [Deadlock](https://store.steampowered.com/app/1422450/Deadlock/). It turns the game into a place to play Dota 2's heroes. Each hero:

- uses Dota's own model and animations,
- casts its Dota abilities on Deadlock's ability keys,
- plays Dota's particle effects and spell sounds,
- has a Dota auto attack, and
- speaks its Dota voice lines.

It started with Invoker (all ten invokes, cast from the three orbs) and now has 31 heroes.

**Powered by [Modlock](https://github.com/paralin/modlock)**, which lets you write Deadlock game modes in TypeScript. **Built with [Claude](https://claude.com/claude-code)**: Claude Code wrote the mod, the Dota asset pipeline and these docs, working with its author.

> [!IMPORTANT]
> This repository contains **no Valve assets**. Each player builds the models, particles, icons and sounds from their own Dota 2 install, on their own PC. Dota 2 and Deadlock belong to Valve; this is a fan project with no tie to Valve.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/talk.jpg" alt="Ancient Apparition facing Tiny and Earth Spirit in the lineup, with a talk prompt"></td>
    <td width="50%"><img src="docs/screenshots/earth-spirit.jpg" alt="Earth Spirit with his Dota ability bar"></td>
  </tr>
  <tr>
    <td align="center"><sub>Walk up to a hero and press <b>R</b> to hear a voice line. Hold <b>R</b> to play as that hero.</sub></td>
    <td align="center"><sub>Earth Spirit with his five Dota abilities and stone remnant charges</sub></td>
  </tr>
</table>

<p align="center"><img src="docs/screenshots/ability-bar.jpg" alt="Close-up of Earth Spirit and the ability bar" width="55%"></p>

## Heroes

| | | | |
|---|---|---|---|
| Abaddon | Alchemist | Ancient Apparition | Anti-Mage |
| Arc Warden | Axe | Bane | Batrider |
| Beastmaster | Bloodseeker | Bounty Hunter | Brewmaster |
| Bristleback | Broodmother | Centaur Warrunner | Chaos Knight |
| Chen | Crystal Maiden | Earth Spirit | **Invoker** |
| Juggernaut | Legion Commander | Lion | Marci |
| Nature's Prophet | Necrophos | Puck | Pudge |
| Sniper | Tiny | Witch Doctor | |

New heroes are added a few at a time, in alphabetical order.

## Features

- **Dota kits.** Abilities follow Dota's numbers and mechanics: channels, toggles, passives, recasts, summons, stuns, slows, taunts and dispels. Ranges and radii match Dota. Cooldowns are shorter, and there is no mana, since Deadlock is a shooter.
- **Dota look and sound.** Each spell plays Dota's particle effects (with their control points), Dota's spell and impact sounds, and the hero's ability call-outs, kill, death and respawn lines.
- **A Dota-style start.** The match opens at mid with the heroes lined up in two teams. Walk up to one and press **R** to hear it speak. Hold **R** to take it over: it becomes you, and the hero you were playing walks back to its place in the line.
- **Cinema.** `/cinema <hero>` is a short film of a hero's kit. `/cinema epic` stages a 2v2 battle and `/cinema 10` a 5v5. `/photo` takes a group photo.
- **Multiplayer.** Friends can join your game with a join code.

## Controls

Deadlock's default keys. The mod can't read rebinds.

| Key | Does |
|---|---|
| `1` `2` `3` `4` | the hero's abilities (`V` is a fifth where a hero has one) |
| Fire | the hero's Dota auto attack |
| `R` at a standing hero | it says a voice line |
| Hold `R` at a standing hero | play as that hero |

Chat commands:

| Command | Does |
|---|---|
| `/help` | lists every command |
| `/hero <id>` | switches hero, e.g. `/hero crystal_maiden` |
| `/cinema <hero>` | a hero showcase; also `epic`, `10`, `photo`, `off` |
| `/cooldowns on` | turns cooldowns on (they start off) |
| `/creeps on` | turns lane creeps on |
| `/mobs N` | spawns waves of N enemies to fight |
| `/mid off` | start in the base, the way Deadlock does |

## Playing

### From a release (no coding)

If the [Releases](../../releases) page has a zip:

1. Download it and unzip it somewhere short, such as `C:\Games`.
2. Double-click **`Play.cmd`**.

The first run installs what the mod needs and builds the heroes from your own Dota 2 files. That takes 20-40 minutes. After that, the game starts in about a minute. The zip's `README.txt` covers playing with friends and taking the mod out before a normal match.

### Building it yourself

You need:

| | |
|---|---|
| **Windows 10 or 11** | |
| **Deadlock** and **Dota 2**, installed through Steam | Dota is free, about 40 GB. Nothing is taken from it but the files this mod needs; you never have to play it. |
| **[Modlock](https://github.com/paralin/modlock)** | runs the mod's server and launches Deadlock with it |
| **[Modlock Tools](https://github.com/paralin/modlock-sdk)** | Deadlock's resource compiler, to compile the Dota models and effects |
| **[Node.js](https://nodejs.org) 22 or newer** | runs the build scripts |
| **[Python](https://www.python.org) 3** (3.14 tested) | prepares the exported models; standard library only |
| **[.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0)** | builds `tools/dota-export`, which reads Dota's files |
| **Git** | to clone the repository |
| about 5 GB of free space | |

**1. Install Modlock and Modlock Tools** in PowerShell:

```powershell
irm https://raw.githubusercontent.com/paralin/modlock/master/install.ps1 | iex
irm https://raw.githubusercontent.com/paralin/modlock-sdk/master/install.ps1 | iex
```

Modlock Tools installs into `%USERPROFILE%\modlock-tools`. It downloads a few of Deadlock's files with your Steam account, so it shows a QR code once: scan it with the Steam app on your phone.

**2. Clone the repository:**

```powershell
git clone https://github.com/flooyd/invoker-deadlock.git
cd invoker-deadlock
```

**3. Tell the scripts where your games are,** if Steam isn't in `C:\Program Files (x86)\Steam`:

```powershell
$env:DOTA_VPK     = 'D:\SteamLibrary\steamapps\common\dota 2 beta\game\dota\pak01_dir.vpk'
$env:DEADLOCK_DIR = 'D:\SteamLibrary\steamapps\common\Deadlock'
$env:DEADLOCK_VPK = "$env:DEADLOCK_DIR\game\citadel\pak01_dir.vpk"
```

**4. Build the heroes from your Dota 2 files.** Close Deadlock first. This exports each model, merges and compiles it for Deadlock, and then builds the particles, icons and spell sounds. It takes 20-40 minutes the first time:

```powershell
.\assets\build.ps1 abaddon alchemist ancient_apparition antimage arc_warden axe bane batrider beastmaster `
  blood_seeker bounty_hunter brewmaster bristleback broodmother centaur chaos_knight chen crystal_maiden `
  earth_spirit furion gyro invoker juggernaut legion_commander lion marci necrolyte puck pudge sniper `
  tiny_01 tiny tiny_04 vengeful witchdoctor creep_2021_radiant creep_2021_dire -NoScaffold
```

`-NoScaffold` keeps the hero code in `heroes/` as it is. Without it, the script writes a fresh placeholder folder for any hero it hasn't seen.

**5. Build the voice lines and sounds, then the mod:**

```powershell
node scripts\voice.mjs
node scripts\dotasounds.mjs
& "$env:LOCALAPPDATA\Programs\modlock\modlock.exe" build
```

**6. Play:**

```powershell
.\play.ps1
```

`play.ps1` copies the compiled files into Deadlock and starts Deadlock with the mod. While it runs, saving any `.ts` file reloads the mod in your game.

> [!WARNING]
> The mod adds its files to Deadlock's install. Run `.\play.ps1 -Unmount` before you play a normal Deadlock match.

### After a game update

If a Deadlock or Dota update breaks the build:

1. Run `Update.cmd` in your `modlock-tools` folder.
2. Run step 4 again. To export a hero again from scratch, add `-Export`.

## Development

| Path | What it holds |
|---|---|
| `main.ts` | lifecycle, players, chat commands |
| `heroes/` | one folder per hero. Invoker is hand-written; the rest are data-driven `simpleHero`s with one file per spell |
| `core/` | aiming, the player's model, Dota particles (`dotaFx`), sounds (`dotaSound`), voice lines, status effects, homing projectiles, auto attacks |
| `world/` | the standing heroes at mid, and where the player starts |
| `cinema/` | hero showcases and staged battles |
| `mobs/` | unit AI for summons, creeps and enemy waves |
| `assets/`, `tools/dota-export/`, `scripts/` | the pipeline that exports Dota's files and compiles them for Deadlock |
| `release/`, `scripts/release.ps1` | the one-click player download |

- **Adding a hero:** [`ADDING_A_HERO.md`](ADDING_A_HERO.md). `.\assets\build.ps1 <hero>` imports a hero and writes its folder from Dota's data. Its spells start as placeholders until they're written.
- **What's been learned:** [`NOTES.md`](NOTES.md) collects the engine quirks, approximations and things that broke.
- **Releases:** `.\scripts\release.ps1` builds `dist\InvokerDeadlock-<version>.zip` and refuses to include any Valve file.

## Credits

- **[Modlock](https://github.com/paralin/modlock)** by paralin: the TypeScript runtime for Deadlock game modes, plus the toolkit this mod compiles with.
- **[Claude](https://claude.com/claude-code)** (Claude Code by Anthropic): wrote the code, the asset pipeline and the docs with the author.
- **[ValveResourceFormat](https://github.com/ValveResourceFormat/ValveResourceFormat):** reads and decompiles Dota's files inside `tools/dota-export`.
- **Valve:** made Dota 2 and Deadlock. Every hero, model, effect, sound and voice line is theirs, and is built locally from each player's own copy of the games.

## License

The code, scripts and docs in this repository are [MIT](LICENSE). That covers this project's own work only: Dota 2 and Deadlock, and every asset built from them, belong to Valve and are not licensed here.
