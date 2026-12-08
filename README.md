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
<img alt="32 heroes" src="https://img.shields.io/badge/heroes-32-8a2be2?style=flat-square">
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

It started with Invoker (all ten invokes, cast from the three orbs) and now has 32 heroes.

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
| Meepo | Nature's Prophet | Necrophos | Puck |
| Pudge | Sniper | Tiny | Witch Doctor |

New heroes are added a few at a time, in alphabetical order.

## Features

- **Dota kits.** Abilities follow Dota's numbers and mechanics: channels, toggles, passives, recasts, summons, stuns, slows, taunts and dispels. Ranges and radii match Dota. Cooldowns are shorter, and there is no mana, since Deadlock is a shooter.
- **Dota look and sound.** Each spell plays Dota's particle effects (with their control points), Dota's spell and impact sounds, and the hero's ability call-outs, kill, death and respawn lines.
- **A Dota-style start.** The match opens at mid with the heroes lined up in two teams. Walk up to one and press **R** to hear it speak. Hold **R** to take it over: it becomes you, and the hero you were playing walks back to its place in the line.
- **Cinema.** `/cinema <hero>` is a short film of a hero's kit. `/cinema epic` stages a 2v2 battle, `/cinema 10` a 5v5 and `/cinema roshan` a fight in Roshan's pit. `/photo` takes a group photo.
- **AI heroes.** `/enemies` and `/allies` bring in heroes that fight with their real kits and items. `/rematch` fights the last cinema battle for real, and `/rematch join` puts you in it. `/match` is a 6v6 on the three lanes, you and five AI allies against six.
- **Dota items.** `/buy` puts Blink Dagger, Black King Bar, Force Staff, Eul's Scepter, Shiva's Guard, Scythe of Vyse, Dagon or Refresher Orb on a free item key.
- **Roshan.** He waits in the Mid Boss pit under the bridge and drops the Aegis.
- **Multiplayer.** Friends can join your game with a join code.

## Controls

Deadlock's default keys. The mod can't read rebinds.

| Key | Does |
|---|---|
| `1` `2` `3` `4` | the hero's abilities (`V` is a fifth where a hero has one) |
| Fire | the hero's Dota auto attack |
| `Z` `X` `V` | items you bought, on whichever of these keys the hero leaves free |
| Hold `C` | look around: the camera turns, the hero keeps facing the same way |
| `Tab` | switch to your next unit: Meepo's clones, Arc Warden's Tempest Double, Chaos Knight's phantasms |
| `R` at a standing hero | it says a voice line |
| Hold `R` at a standing hero | play as that hero |

Invoker is the exception: `1` `2` `3` are Quas, Wex and Exort, `4` is Invoke, `Z` and `X` cast the two invoked spells, and Fire throws his orbs.

## Chat commands

Type them in chat. `/help` lists them in game too. `[ ]` marks optional words, `|` separates choices.

### Playing

| Command | Does |
|---|---|
| `/help` | your hero's keys and every command |
| `/hero [id]` | switch hero, e.g. `/hero crystal_maiden`. Without an id, lists them all |
| `/tab` | the same as the `Tab` key: switch to your next unit |
| `/mid [on\|off]` | `/mid` takes you to mid. `on`/`off` sets where you start: at mid with the lineup (default) or in the base, as in Deadlock |
| `/cooldowns [on\|off]` | turn cooldowns on or off; without a word it toggles. They start **off** |
| `/refresh` | reset your cooldowns |
| `/dmg [reset]` | damage dealt by each spell since the last reset |
| `/cam ...` | the camera: see [Camera](#camera) below |

### Camera

The mod's camera sits further back and higher than Deadlock's, so it feels more like Dota while staying behind your hero. It still looks where you aim, so look down with the mouse to see more of the ground.

| Command | Does |
|---|---|
| `/cam <back> <up>` | how much further back and higher than Deadlock's camera, e.g. `/cam 300 160`. Back goes up to 600, up to 300 (negative values bring it closer or lower) |
| `/cam center` | toggle: your hero in the middle of the screen instead of over the shoulder |
| `/cam narrow` | toggle: a field of view 20° narrower (90° becomes 70°), which flattens the picture as Dota's distant camera does |
| `/cam reset` | back to the default, with center and narrow off |
| `/cam off` | Deadlock's own camera |

| Setting | Commands |
|---|---|
| **Default** | `/cam 140 55` (center and narrow off) |
| **Most like Dota** | `/cam 450 250`, `/cam center`, `/cam narrow` |
| In between | `/cam 300 160`: about twice the default, with the whole hero and the space around it in view |

The Dota-like setting is a starting point, not yet tuned in game: adjust the two numbers until it feels right. Center and narrow stay on when you change the numbers.

### World

| Command | Does |
|---|---|
| `/creeps [on\|off]` | Dota lane creeps fighting at mid (on by default) |
| `/roshan [here\|off]` | Roshan in the Mid Boss pit under the bridge (on by default). `here` puts him in front of you, `off` sends him away. He drops the Aegis |
| `/mobs <n>` | keep `n` enemy units around to fight; `/mobs 0` stops them |
| `/spawn [trooper\|neutral\|gangster\|brute]` | one enemy unit in front of you |
| `/addspawn` | save where you stand as a spawn point for `/mobs` |
| `/spawns [clear]` | count the saved spawn points, or clear them (without any, mobs appear in a ring around you) |
| `/npcs [reset]` | `/npcs` removes the standing heroes; `/npcs reset` places them around you |

### Items

| Command | Does |
|---|---|
| `/buy <item>` | put an item on a free item key (`Z` `X` `V`) |
| `/sell <item>` | take it off |
| `/items [cost on\|off]` | list the items. `cost on` makes buying cost souls (free by default) |

Items: `blink` (Blink Dagger), `bkb` (Black King Bar), `force` (Force Staff), `euls` (Eul's Scepter), `shiva` (Shiva's Guard), `sheepstick` (Scythe of Vyse), `dagon`, `refresher` (Refresher Orb). Full names work too: `/buy black king bar`.

### AI heroes

| Command | Does |
|---|---|
| `/enemies [n] [heroes...]` | AI heroes on the other team, in front of you, e.g. `/enemies 3` or `/enemies pudge lion`. They fight with their real kits and two items each, and come back when they die |
| `/allies [n] [heroes...]` | the same on your team |
| `/enemies off`, `/allies off` | send that side away |
| `/bots [off]` | who's in and how the rematch stands; `off` sends every AI hero away |
| `/rematch [join] [heroes...]` | fight the last cinema battle for real (or a 2v2 of the heroes named, random when none). `join` makes you the first Radiant hero |
| `/rematch status`, `/rematch off` | how it's going; end it |
| `/match [west\|mid\|east] [heroes...]` | a 6v6 on the three lanes: you and five AI allies against six AI enemies, two per lane per side. You start in your base in the lane named (random when none); named heroes are your allies first, then the enemies. They walk their lanes, fight, go home to heal, and come back after dying |
| `/match status`, `/match off` | the score and each lane; end it |

### Cinema

The camera flies to the first shot and waits a few seconds so you can start recording.

| Command | Does |
|---|---|
| `/cinema` | DOTALOCK: five heroes name themselves on the mid bridge |
| `/cinema <hero>` | a showcase of that hero's kit, then you play it, e.g. `/cinema earth spirit` |
| `/cinema epic <h1> <h2> <h3> <h4>` | the four introduced, then a 2v2 battle on the bridge; the first two are Radiant |
| `/cinema 10 [heroes...]` | a 5v5 battle; missing heroes are picked at random |
| `/cinema roshan [heroes...]` | Invoker and friends against Roshan in his pit, with two Dire heroes ambushing them |
| `/cinema photo`, `/photo`, `/group photo` | every hero posing on the bridge for a group photo, DOTALOCK above |
| `/cinema off` | stop and fly back |

Add `here` to film where you stand, or a number for how many seconds the camera waits first, e.g. `/cinema epic juggernaut earth_spirit pudge lion 10`.

### Hero tools

| Command | Does |
|---|---|
| `/<hero id> refresh` | reset that hero's cooldowns (you must be playing it) |
| `/<hero id> cast <1-5\|spell>` | cast a spell for free, e.g. `/pudge cast 1` |
| `/<hero id> attack` | one auto attack |
| `/invoker give <combo>`, `/invoker cast <combo>` | invoke a spell, or invoke and cast it, e.g. `/invoker cast EEW` |
| `/invoker gun` | swap Fire between his orbs and the stock gun |
| `/invoker orb`, `/invoker orbs [q\|w\|e\|attach\|orbit\|off]` | try other looks for his attack and floating orbs |
| `/combos` | Invoker's ten combos |

### Debugging

| Command | Does |
|---|---|
| `/iscale <n>` | your hero model's scale (default 0.4) |
| `/iyaw <degrees>` | turn your hero model |
| `/anim <sequence>` | play one of the model's animations, e.g. `/anim cold_snap` |
| `/freelook` | toggle look-around (what holding `C` does) |
| `/look [on\|off\|face\|state\|parent]` | the Dota model: `off` shows the stock hero, `face` toggles facing where you run or where you aim |
| `/voicetest` | aim at a standing hero to hear its lines |
| `/ai [hybrid\|script\|native]` | how enemy units are driven, and what they've hit |
| `/inputlog` | show each key event in chat |
| `/where` | your position and facing |

## Playing

### From a release (no coding)

If the [Releases](../../releases) page has a download:

- **Windows:** download `InvokerDeadlock-<version>-windows.zip`, unzip it somewhere short, such as `C:\Games`, and double-click **`Play.cmd`**.
- **Linux:** start Deadlock once through Steam (so Steam installs Proton), install `ffmpeg`, then download `InvokerDeadlock-<version>-linux.tar.gz`, unpack it (`tar -xzf ...`) and run **`play.sh`** (double-click it, or `./play.sh` in a terminal).

The first run installs what the mod needs and builds the heroes from your own Dota 2 files. That takes 20-40 minutes on Windows, longer on Linux. After that, the game starts in about a minute. The download's `README.txt` covers playing with friends and taking the mod out before a normal match.

### Building it yourself

You need:

| | |
|---|---|
| **Windows 10 or 11**, or **Linux** (see [Building on Linux](#building-on-linux)) | |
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
git clone https://github.com/flooyd/invoker_deadlock.git
cd invoker_deadlock
```

**3. Tell the scripts where your games are,** if Steam isn't in `C:\Program Files (x86)\Steam`:

```powershell
$env:DOTA_VPK     = 'D:\SteamLibrary\steamapps\common\dota 2 beta\game\dota\pak01_dir.vpk'
$env:DEADLOCK_DIR = 'D:\SteamLibrary\steamapps\common\Deadlock'
$env:DEADLOCK_VPK = "$env:DEADLOCK_DIR\game\citadel\pak01_dir.vpk"
```

**4. Build everything from your Dota 2 files.** Close Deadlock first. This exports each model the mod uses, merges and compiles it for Deadlock, builds the effects, icons, voice lines and spell sounds, and then the mod. It takes 20-40 minutes the first time:

```powershell
node assets\build.mjs --all
```

To build one hero: `node assets\build.mjs <hero> --no-mount`.

**5. Play:**

```powershell
.\play.ps1
```

`play.ps1` copies the compiled files into Deadlock and starts Deadlock with the mod. While it runs, saving any `.ts` file reloads the mod in your game.

> [!WARNING]
> The mod adds its files to Deadlock's install. Run `.\play.ps1 -Unmount` before you play a normal Deadlock match.

### Building on Linux

The mod builds and plays on Linux (tested on CachyOS). Deadlock and Valve's resource compiler are Windows programs, so both run through Steam's Proton: modlock starts the game server with it, and the build scripts run the compiler with it in a Wine prefix of their own (`~/.cache/invoker-deadlock/proton`). The sounds are converted with `ffmpeg` instead of Windows' codecs.

**1. Install the packages** (Arch and CachyOS; other distributions have the same ones):

```sh
sudo pacman -S --needed nodejs dotnet-sdk ffmpeg python git
```

**2. Set up Steam.** Install **Deadlock** and **Dota 2**. Start Deadlock once through Steam and quit at the menu: Steam then installs Proton and the Linux runtime it runs in.

**3. Install Modlock and Modlock Tools.** Modlock Tools needs Deadlock installed, and shows a QR code once: scan it with the Steam app on your phone.

```sh
curl -fsSL https://raw.githubusercontent.com/paralin/modlock/master/install.sh | sh
curl -fsSL https://raw.githubusercontent.com/paralin/modlock-sdk/master/install.sh | bash
```

**4. Clone the repository:**

```sh
git clone https://github.com/flooyd/invoker_deadlock.git
cd invoker_deadlock
```

**5. Play** (close Deadlock first):

```sh
./play.sh                # the first run builds everything, then plays
./play.sh --unmount      # before a normal match
./play.sh --rebuild      # build everything again (after a Deadlock or Dota update)
./play.sh --server       # the server only; join from Deadlock's console: connect 127.0.0.1:27067
```

The first run builds everything (`node assets/build.mjs --all`): every model the mod uses (each hero under `heroes/`, the models other code borrows, the lane creeps and Roshan), the ability icons, effects, voice lines and sounds, then `modlock build`. It takes an hour or more, because each run of Valve's compiler starts Proton, and some steps (icons, effects, voice lines) print nothing for minutes at a time: it isn't stuck. Later starts skip it and take about a minute. While it runs, saving any `.ts` file reloads the mod in your game.

`node assets/build.mjs` checks for the compiler, modlock, Proton and ffmpeg first, and says what to install when one is missing. To build one hero: `node assets/build.mjs <hero> --no-mount`.

The scripts find Steam's libraries (`~/.local/share/Steam`, `~/.steam/steam`, Flatpak) and the games in them. When they can't, set `DEADLOCK_DIR`, `DEADLOCK_VPK` and `DOTA_VPK` as in step 3 of the Windows build, with Linux paths; `MODLOCK_PROTON` picks a Proton other than the newest installed.

### After a game update

If a Deadlock or Dota update breaks the build:

1. Update Modlock Tools: run `Update.cmd` in your `modlock-tools` folder (Windows), or its installer again (Linux, step 3).
2. Build again: `node assets/build.mjs --all` (Windows), or `./play.sh --rebuild` (Linux). To export a hero again from scratch: `node assets/build.mjs <hero> --export`.

## Development

| Path | What it holds |
|---|---|
| `main.ts` | lifecycle, players, chat commands |
| `heroes/` | one folder per hero. Invoker is hand-written; the rest are data-driven `simpleHero`s with one file per spell |
| `core/` | aiming, the player's model, Dota particles (`dotaFx`), sounds (`dotaSound`), voice lines, status effects, homing projectiles, auto attacks |
| `world/` | the standing heroes at mid, and where the player starts |
| `cinema/` | hero showcases and staged battles |
| `bots/` | AI heroes, `/enemies`, `/allies` and the rematch |
| `items/` | the Dota items (`/buy`) |
| `mobs/` | unit AI for summons, creeps and enemy waves; Roshan |
| `assets/`, `tools/dota-export/`, `scripts/` | the pipeline that exports Dota's files and compiles them for Deadlock |
| `release/`, `scripts/release.mjs` | the one-click player downloads (Windows: `setup.ps1` and `.cmd`; Linux: `setup.sh`, `launch.sh`, `release/linux/`) |

- **Adding a hero:** [`ADDING_A_HERO.md`](ADDING_A_HERO.md). `.\assets\build.ps1 <hero>` imports a hero and writes its folder from Dota's data. Its spells start as placeholders until they're written.
- **What's been learned:** [`NOTES.md`](NOTES.md) collects the engine quirks, approximations and things that broke.
- **Releases:** `node scripts/release.mjs` builds `dist/InvokerDeadlock-<version>-windows.zip` and `-linux.tar.gz` (needs `dotnet` and, off Windows, `bsdtar` for the zip) and refuses to include any Valve file.

## Credits

- **[Modlock](https://github.com/paralin/modlock)** by paralin: the TypeScript runtime for Deadlock game modes, plus the toolkit this mod compiles with.
- **[Claude](https://claude.com/claude-code)** (Claude Code by Anthropic): wrote the code, the asset pipeline and the docs with the author.
- **[ValveResourceFormat](https://github.com/ValveResourceFormat/ValveResourceFormat):** reads and decompiles Dota's files inside `tools/dota-export`.
- **Valve:** made Dota 2 and Deadlock. Every hero, model, effect, sound and voice line is theirs, and is built locally from each player's own copy of the games.

## License

The code, scripts and docs in this repository are [MIT](LICENSE). That covers this project's own work only: Dota 2 and Deadlock, and every asset built from them, belong to Valve and are not licensed here.
