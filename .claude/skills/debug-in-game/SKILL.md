---
name: debug-in-game
description: Diagnose something the user saw in their live game — a spell that does nothing, a missing effect or model, a HUD that vanished, an error — from the server log, in-game commands and the generated files, without disturbing their session. Use when the user reports "X doesn't work" or "I don't see Y" while playing.
---

# Debugging what the user sees

Check `live-session` first: if they're playing, read but don't restart,
mount or self-test.

1. **The log.** `build/server.log` is the running server's output, with
   the mod's `log(...)` lines.
   ```bash
   grep -n -i "ticker failed\|error\|refused\|panic\|warn\|\[invoker\]" build/server.log | tail -40
   ```
   - `ticker failed: ...` is an exception inside a moving spell.
   - `refused` on a HUD update means a bad image src. Only `file://{images}/`
     and `s2r://panorama/images/` srcs work; a web URL rejects the whole HUD.
   - Precache errors mean a declared path doesn't exist, or the game wasn't
     restarted after adding it.
2. **In-game commands the user can type:**
   - `/hero <id>` switches hero.
   - `/<hero> cast 1-4` casts free.
   - `/<hero> refresh` resets cooldowns.
   - `/<hero> attack` fires once.
   - `/dmg` gives the damage tally by source label.
   - `/mobs N` spawns mobs.
   - `/help` lists the rest.

   Ask for `/dmg` output when "it does no damage".
3. **Common causes, by symptom:**
   - **The spell does nothing.** `cast` returned a reason (it shows on the
     HUD), or nothing is in range. A moving spell found no floor (`floorAt`,
     not `ground()`).
   - **No visual.**
     - The Dota particle wasn't compiled (check `core/particles.gen.ts`).
     - The game wasn't restarted since it was.
     - The control points are wrong (a radius of 0).
     - The fallback hero isn't precached.
   - **No sound.** `node scripts/sounds.mjs` finds a wrong name.
   - **A model is missing.** It isn't mounted (`node scripts/mount.mjs
     status`), or there was no restart.
   - **Every hero shows another's HUD or keys.** The seat is stale; see
     NOTES.md, "Picked hero across reloads".
4. **Reproduce headless** once their game is closed: `node scripts/selftest.mjs`
   (`selftest`), and add a step for the case.
5. **Write down what you learned** in NOTES.md ("Breakages" or the matching
   section).
