---
name: npcs-and-summons
description: Put Dota models into the world as standing NPCs (props playing idle) or as the look of a fighting unit (summons like Forge Spirit, mobs), and add new unit kinds. Use for NPCs, summons, spirits, creeps, bosses.
---

# NPCs and summons

Everything here goes through `core/puppet.ts`. A puppet is an animated
model prop, driven with the animation inputs `SetAnimationLooping`,
`SetDefaultAnimationLooping` and `SetAnimationNotLooping`.

- `dotaPuppet('<catalogue name>', overrides?)` builds options from
  `core/models.gen.ts` and declares the model for precache. Call it at
  module level, in a `const`.
- `Puppet.stand(options, position, facing)` creates a standing model that
  loops its idle.
- `Puppet.ride(options, entity)` parents the model to a unit and hides the
  unit's own body. Then:
  - `setMoving(stepped, now)` runs every frame and switches idle and run,
    with a 0.25 s hold;
  - `attack(now)` and `die(now)` play the one-shots.

## Standing NPCs

Every registered hero stands automatically. `main.ts` passes the roster to
`setStandees` (looking each hero's model up in the catalogue by its look's
resource path), and `world/npcs.ts` stands them in the **lineup at mid**
(`world/lineup.ts`): two lines of seven facing each other across mid lane,
`ours` (Radiant, the player's side, south) and `theirs` (Dire, north), with
the player starting behind their own team (`playerStart`, `/mid on|off`).

- A new hero stands as soon as it's registered and its model is built.
  Put it in `ours` or `theirs` (keep the sides even; the user may say which);
  heroes in neither list stand in a second row, alternating sides. A hero
  with no catalogue model is skipped and logged as
  `[npcs] <name> has no catalogue model`.
- Without a lineup spot (`/mid off`) they stand in a fan in front of the
  player.
- `standeesFrame` runs every frame and places them whenever none stand and a
  living player has settled for 1.5 s. That covers the first load, hot
  reloads and new worlds. The fan turns to the first direction where every
  spot has floor near the player's height and a clear line of sight.
- `/npcs` removes them, `/npcs reset` places them around you again.
- They are props, with no health and no collision.
- **Talking.** Aim at one within 400 and press R (`talkKeys`): `talkTo`
  plays one of its Dota spawn lines (`core/voice.gen.ts`, built by
  `scripts/voice.mjs`), and `npcHud` puts the prompt and subtitle on the HUD.
  Never use `player.chat` for NPC text: every chat line clicks (NOTES.md,
  "Dota voice lines"). `/voicetest` near one checks why a line is silent.
- **Taking one over.** Holding R `holdToPlay` seconds on a standing hero
  makes the player that hero in its spot (main.ts `holdFrame` -> `takeOver`,
  `aimedHero` gives its id and spot). The hero a player plays never stands:
  main.ts calls `setPlayedHeroes` every frame and the lineup removes that
  standee and puts back any hero no longer played (Invoker has a lineup spot
  for this). Anything that changes a seat's hero gets this for free.
- A standing NPC that isn't a hero (a shopkeeper, a quest giver) needs its
  own list next to `standees`; the hero fan is built only from `setStandees`.

## Lane creeps

`mobs/creeps.ts`: a Radiant and a Dire wave of Dota's 2021 lane creeps
(three melee, one ranged) fight under the mid bridge, immortal practice
targets that unit-target spells can hit. Put back whenever one is missing;
`/creeps off|on`. NOTES.md "Lane creeps at mid".

## A fighting unit that wears a Dota model

A unit is a real Deadlock NPC, so guns hit it, it has health and gives souls.
The model rides its hidden body. Add a kind to `mobs/kinds.ts`:

```ts
myUnit: {
  id: 'my_unit', className: 'npc_trooper', unit: 'trooper_normal',   // a pair from survey.json that spawns alive
  health: 500, speed: 350, range: 150, damage: 30, interval: 1, aggro: 2000,
  look: dotaPuppet('brewmaster_earthspirit'),
},
```

Spawn it with `spawnUnit(kinds.myUnit, team, at, { owner, seconds, yaw })`.
`owner` credits its hits to a player, and `seconds` makes it expire.
`mobs/ai.ts` walks it, attacks with it (hybrid AI), plays its puppet's
animations and removes the puppet with it.

A Dota-style fighter sets `scripted: true` (the mod deals its hits, its
Deadlock gun never fires), `windup`, `swingSound`/`hitSound`, and for a
ranged one `projectile: { fly, speed, impactSound }` and `chest`.
`onHit(target, unit)` runs after each of its hits: an on-hit effect such as
the Razorback's slowing poison. Worked examples: `tempestDouble`,
`razorback`.

A summon with no enemy in reach stands still unless its kind sets
`followsOwner: <distance>`: then it walks back to within that distance of its
owner. A copy of the hero (same model: Meepo's clones, Tempest Double,
phantasms) sets `controllable: true`, and Tab swaps the player into it
(`core/control.ts`: places and health shares trade; the mod can't put a
player inside an NPC). Worked example: `meepoClone`.

A camp unit or boss sets `leash: <distance>`: it fights only enemies
within that range of where it spawned (`home`) and walks back when there are
none. A boss on team 4 (neutral) fights both teams. Worked example:
Roshan (`mobs/roshan.ts`: his kind, his spells run from `roshanFrame`, the
Aegis; NOTES.md "Roshan").

A summon that flies (Beastmaster's hawks) can't be a unit: units walk.
Place the model with `model({ resource: declare(path), ... })`, `move` it
every frame from the spell's `frame`, and drive its animation with
`playLoop`/`playOnce` (core/puppet.ts). It can't be hit.

If the model can't spawn (not mounted, or not precached since the last
restart), the stock body shows with the kind's `tint`, and the log says why
once.

## Checks

- `modlock build`.
- Self-test: `[npcs] placed N of N`, and `model yes` on units with a look in
  the final unit dump.
- In game, after restarting `modlock dev`: idle plays, run switches as it
  moves, and it faces the right way. If it doesn't face the right way, set
  `yaw` in the options.

Open question: whether a dying trooper's ragdoll shows the stock body for a
moment.
