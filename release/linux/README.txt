Invoker in Deadlock (Linux)
===========================

Play Dota heroes in Deadlock: Invoker, Nature's Prophet, Puck, Brewmaster,
Pudge, Crystal Maiden, Sniper, Earth Spirit, Tiny, Juggernaut, Ancient
Apparition and many more, with their Dota abilities, models, effects and
voices.

You need
--------
- Linux on a 64-bit PC, and Steam with Deadlock installed. Start Deadlock
  once through Steam first (close it at the menu): Steam then installs
  Proton, which runs Deadlock and this mod's tools.
- Dota 2 installed in Steam (free, about 40 GB). The heroes' models, effects
  and voices are built from your own copy of Dota 2; nothing of Valve's comes
  in this download. You never have to play Dota, and you can uninstall it
  after the first setup.
- ffmpeg and python3 (most distributions have python3 already). On Arch or
  CachyOS:   sudo pacman -S --needed ffmpeg python
  On Ubuntu or Debian:   sudo apt install ffmpeg python3
  The setup says so if anything is missing.
- About 5 GB more free space (45 GB if Deadlock is on a different drive
  from your home folder).

Play
----
1. Unpack this folder anywhere:   tar -xzf InvokerDeadlock-*-linux.tar.gz
2. Double-click play.sh (if your file manager asks, choose Run or Execute),
   or run ./play.sh in a terminal.

The first time it installs what it needs and builds the heroes. That takes
30-60 minutes:
- modlock, which runs the mod's server (into ~/.local/bin)
- Modlock Tools, Deadlock's compiler (into ~/modlock-tools). It downloads a
  few of Deadlock's files with your Steam account: when it shows a QR code,
  scan it with the Steam app on your phone.
- Node.js, kept inside this folder (unless you have Node.js 22 or newer).

After that play.sh starts Deadlock with the mod in a minute or so. Keep its
window open while you play. In the game, type /help in chat for the commands
and /hero <name> to switch heroes. Abilities are on 1-4 (and V for a fifth),
using Deadlock's default keys.

Play with friends
-----------------
Everyone runs the setup once (play.sh), so everyone has the heroes built.
- One player runs host-for-friends.sh. It prints a join code.
- Everyone else runs join-a-friend.sh and types that code.

Before a normal Deadlock match
------------------------------
The mod adds its files to Deadlock's install. Run remove-from-deadlock.sh
before playing normal Deadlock; play.sh puts them back next time. Close
Deadlock before running any of these.

If something goes wrong
-----------------------
- The window says what stopped it. The full log is mod/.setup/setup.log:
  send it to whoever gave you the mod.
- After a Deadlock update, if the build fails, run the Modlock Tools
  installer again to update it:
    curl -fsSL https://raw.githubusercontent.com/paralin/modlock-sdk/master/install.sh | bash
  then build again:   mod/release/setup.sh rebuild
