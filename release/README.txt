Invoker in Deadlock
===================

Play Dota heroes in Deadlock: Invoker, Nature's Prophet, Puck, Brewmaster,
Pudge, Crystal Maiden, Sniper, Earth Spirit, Tiny, Juggernaut and Ancient
Apparition, with their Dota abilities, models, effects and voices.

You need
--------
- Windows 10 or 11, and Steam with Deadlock installed.
- Dota 2 installed in Steam (free, about 40 GB). The heroes' models, effects
  and voices are built from your own copy of Dota 2; nothing of Valve's comes
  in this download. You never have to play Dota, and you can uninstall it
  after the first setup.
- About 5 GB more free space (45 GB if Deadlock is on a different drive
  from your user folder).

Play
----
1. Unzip this folder anywhere (a short path such as C:\Games is best).
2. Double-click Play.cmd. If Windows asks whether to run it, choose Run.

The first time it installs what it needs and builds the heroes. That takes
20-40 minutes:
- modlock, which runs the mod's server (into %LOCALAPPDATA%\Programs\modlock)
- Modlock Tools, Deadlock's compiler (into your user folder\modlock-tools).
  It downloads a few of Deadlock's files with your Steam account: when it
  shows a QR code, scan it with the Steam app on your phone.
- Node.js, kept inside this folder.

After that Play.cmd starts Deadlock with the mod in a minute or so. Keep its
window open while you play. In the game, type /help in chat for the commands
and /hero <name> to switch heroes. Abilities are on 1-4 (and V for a fifth),
using Deadlock's default keys.

Play with friends
-----------------
Everyone runs the setup once (Play.cmd), so everyone has the heroes built.
- One player double-clicks "Host for friends.cmd". It prints a join code.
- Everyone else double-clicks "Join a friend.cmd" and types that code.

Before a normal Deadlock match
------------------------------
The mod adds its files to Deadlock's install. Double-click
"Remove from Deadlock.cmd" before playing normal Deadlock; Play.cmd puts them
back next time. Close Deadlock before running any of these.

If something goes wrong
-----------------------
- The window says what stopped it. The full log is mod\.setup\setup.log:
  send it to whoever gave you the mod.
- After a Deadlock update, if the build fails, run Update.cmd in your
  modlock-tools folder, then run this from mod\release in PowerShell to build
  again:  .\setup.ps1 rebuild
