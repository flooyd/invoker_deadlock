---
name: deadlock-sounds
description: Find a Deadlock sound event for a spell, attack or summon, and check every sound name the mod plays actually exists. Use when a spell needs a sound, a sound is silent in game, or after writing spells.
---

# Deadlock sounds

Dota's sounds aren't in Deadlock, so spells borrow Deadlock heroes' sound
events. A wrong name plays nothing and logs nothing.

```
node scripts/sounds.mjs                 check every quoted Hero.Thing.Name in the code
node scripts/sounds.mjs hook teleport   search (regex, case-insensitive)
node scripts/sounds.mjs "^Mirage\."     one hero's events
node scripts/sounds.mjs --refresh       rebuild the cache after a game update
```

The list (~3500 events) is read from `soundevents/*.vsndevts_c` in
Deadlock's pak with `modlock kv3`, and cached in `.cache/sound_events.txt`.
**Run the check after writing spells.** It exits 1 on a missing name.

Using one:

- `sound(entity, 'Bebop.Hook.Cast')` plays on an entity; `soundAt(obj, name)`
  plays on a placed object.
- The hero that owns the event goes in the hero's `precacheHeroes`, or it
  won't load. Code names differ from display names: Pocket is `hero_synth`,
  Seven `hero_gigawatt`, Abrams `hero_atlas`. NOTES.md, "Names that must
  exist", has the full roster.

Picks that worked:

| Need | Event |
|---|---|
| hook | `Bebop.Hook.Cast`, `.NPC`, `.Retract` |
| ice | `Kelvin.IceGrenade.Explode`, `Kelvin.IceDome.Cast`, `Kelvin.IceBeam.Start` |
| teleport | `Drifter.Stalkers.Mark.Teleport(.StartCast)` |
| blink | `VampireBat.Blink.Begin` / `.End` |
| slam | `Chessmaster.Queen.Slam` |
| bottle | `Punkgoat.Blasted.Bottle.Smash` |
| roots / nature | `Bookworm.AOEMagic.Root.Proc` |
| shield | `Bookworm.Barrier.Shield.Start` |
| chain lightning | `Gigawatt.PowerSurge.ChainMod.Proc` |
| tornado | `Mirage.A1.Tornado.Cast` |
| melee swing | `Abrams.Melee.Swing` |
