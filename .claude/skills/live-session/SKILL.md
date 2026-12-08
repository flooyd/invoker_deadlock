---
name: live-session
description: Check whether the user is playing (Deadlock and/or their modlock dev session running) before running a self-test, a second dev session, mounting models, or saving half-finished .ts edits. Use at the start of any task that touches the game install or the running mod.
---

# Is the user playing?

Linux (the user's machine since 2026-12-07; the game and `modlock-host`
run under Proton, so they show as `.exe` command lines):

```bash
ps -eo pid,lstart,args | grep -iE '[m]odlock|[d]eadlock\.exe' | grep -v grep
```

Windows: `Get-Process | Where-Object { $_.ProcessName -match 'modlock|deadlock' }`.
The compiler's own Proton prefix (`~/.cache/invoker-deadlock/proton`) runs
`resourcecompiler.exe` during a build; that is not the user playing.

| Running | Meaning | Safe | Not safe |
|---|---|---|---|
| nothing | idle | everything | none |
| `modlock` + `modlock-host` only | the user's dev server, game closed | editing, `modlock build`, compiling (`build.mjs --no-mount`) | mounting (Modlock v0.1.122's server holds `invoker_local`), self-test, a second `modlock dev` |
| plus `deadlock` | playing | editing (it hot-reloads into their game), `modlock build`, `build.mjs --no-mount` | mounting (loaded files are locked), self-test, a second `modlock dev` |

The rules:

- **Saving a `.ts` file hot-reloads their live session.** Make each save leave
  the mod working, and run `modlock build` after edits. Don't create
  throwaway heroes or tests in `heroes/` while they play: they appear in
  their game.
- **`precache` only runs at start.** New models or particles need a restart
  of `modlock dev` (`./play.sh`). Tell the user, since you can't restart
  their session.
- **Never kill their processes.** If a stale self-test server holds port
  4320, kill only that run's `modlock-host.exe` child, by PID, never by name.
- **Mounting** (`node scripts/mount.mjs`) copies to
  `Deadlock/game/citadel/invoker_local` and edits gameinfo.gi in its own
  `// INVOKER LOCAL` block. Since Modlock v0.1.122 a running `modlock dev`
  server holds that folder too, so mount only with nothing running (or let
  the user's next `./play.sh` do it: it mounts first). The script stops,
  changing nothing, if the folder is in use (Windows: the rename fails;
  Linux: it sees `deadlock.exe` or `modlock-host.exe` running). Before normal online matches the user runs `./play.sh --unmount`.
