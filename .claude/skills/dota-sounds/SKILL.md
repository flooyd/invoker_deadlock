---
name: dota-sounds
description: Use Dota 2's own spell, attack and impact sounds (and hero voice lines) in the mod — find a hero's sound events, compile them for Deadlock with scripts/dotasounds.mjs, and play them with dotaSound, soundAtPoint and loopSound. Use when a spell should sound like Dota, a Dota sound is silent, too quiet or cut off, or a hero still plays borrowed Deadlock sounds.
---

# Dota sounds

Every hero has its real sounds in Dota's pak. The pipeline, in order:

1. **Find the hero's events:**
   ```
   node scripts/dotasounds.mjs --find invoker     that hero's event file
   node scripts/dotasounds.mjs --find meteor      any regex, across every event file
   ```
   Each line is `Hero_Invoker.SunStrike.Ignite  vol 1  weapons/hero/invoker/sunstrike_ignite.vsnd`.
   An event with several files plays one at random.
2. **Name it in code**, with a Deadlock fallback (or `''` for none), as
   literal strings at module level:
   ```ts
   const SOUND = {
     cast: dotaSound('Hero_Invoker.ChaosMeteor.Cast', '', 'ult'),
     impact: dotaSound('Hero_Invoker.ChaosMeteor.Impact', 'Forge.Rocket.Barrage.Explode', 'ult'),
   }
   ```
   `'ult'` makes it carry further (Deadlock's ultimate base). The script reads
   the call from the source, so no variables or template strings in it.
3. **Compile:** `node scripts/dotasounds.mjs`. It converts the audio (44.1 kHz
   MP3, the only kind Deadlock plays), writes the events under their Dota
   names, and rewrites `core/sounds.gen.ts`. `build.ps1` and the release
   setup run it too. It prints `MISSING` for a name Dota lacks (the spell then plays
   its fallback).
4. **Play it** (`core/effects.ts`, `core/dotasound.ts`):

   | Where | Call |
   |---|---|
   | on a unit or the caster | `sound(entity, SOUND.cast)` |
   | at a point in the world | `soundAtPoint(point, SOUND.impact)` |
   | as long as something lasts | `const stop = loopSound(carrier, SOUND.loop)`, then `stop()` |

   A sound stops when the entity it plays on is removed. So never play one on
   a particle you are about to remove: use `soundAtPoint`, which makes its own
   carrier. For a moving thing (a tornado, a rolling meteor), make a
   `marker(pos)`, move it each frame, loop the sound on it, and remove it at
   the end.
5. **Check and ship:** `node scripts/sounds.mjs` checks every name, Dota's
   included. Then mount and restart (`.\play.ps1`): sound events load at start.
   Tell the user, and ask them to listen: the server can't tell whether a
   sound played (`emitSound` returns an ID even for a made-up name).

## Which Dota event goes where

Dota's ability code decides, and the names say most of it:

- `.Cast` plays on the caster; the bare name (`Hero_Invoker.ColdSnap`) or
  `.Target` on the target; `.Impact`, `.Discharge`, `.Ignite` at the point.
- `.Loop`, or a bare name on a projectile (`Hero_Invoker.Tornado`), runs while
  the thing lasts. Deadlock plays it once through (4-5 s), not looped: stop
  it when the thing ends.
- `.Charge` runs during a delay and is timed to it (Sun Strike's 1.7 s).
- `Hero_X.Attack` and `.ProjectileImpact` are the auto attack's.

## When it goes wrong

- **Silent.** Is the name in `core/sounds.gen.ts`? Was the game restarted
  since the mount? Did voice.mjs ever run (it builds the root manifest that
  includes ours)? `/voicetest` near an NPC checks the whole sound path.
- **Clicks instead of sound.** The file isn't a 44.1 kHz MP3 in the mount's
  `pak01_dir.vpk` (NOTES.md, "Dota voice lines"). Check with
  `modlock kv3 --block CTRL <x>.vsnd_c`: `m_nFormat` "MP3", `m_nRate` 44100.
- **Too quiet or too loud.** One event: there is no per-event override yet;
  add one beside `gain` in `scripts/dotasounds.mjs`. Everything: change
  `gain` (dB). Rerun the script and mount.
- **Cut off.** It played on something that was removed (see step 4).
- **The caster hears it in their head, not from the world.** Ours build on
  `Base.Ability.Detached` to avoid that; check the event's `base`.

## Voice lines (what a hero says)

Separate from the effects above: `node scripts/voice.mjs` builds each hero's
Dota voice (greetings, ability call-outs, kill, death, respawn), and
`speak(entity, heroId, group, chance)` in `core/voice.ts` plays one.
`abilityGroup(heroId, spellId)` finds a spell's group; if a spell gets the
generic `cast` lines or none, add it to `renamed` there. List a hero's
groups from its captions:
`dota-export cat resource/subtitles/subtitles_<vo>_english.txt`.

**Never commit or publish** the converted audio. It's Valve's and lives under
`~/modlock-tools`. `core/sounds.gen.ts` (names only) is fine.

See NOTES.md, "Dota sounds".
