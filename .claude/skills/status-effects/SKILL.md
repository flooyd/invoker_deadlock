---
name: status-effects
description: Apply and read crowd control and buffs — stun, slow, root, silence, disarm, taunt, haste, lift, push, dispel — with core/status.ts, show them with Dota debuff particles (Marks), and know who obeys them (mob AI, game NPCs, players). Use when a spell disables or buffs, when "the stun/slow/taunt does nothing", or when porting a Dota disable or dispel.
---

# Status effects (`core/status.ts`)

Each effect does two things: gives the game's own modifier where one
exists (so heroes and Deadlock's own NPC AI react), and records it, so the
mod's mob AI (`mobs/ai.ts`), which moves mobs itself, obeys it too.

| Effect | Call | Game side | Mob AI |
|---|---|---|---|
| stun | `stun(e, s)` | `modifier_citadel_stunned` (HUD icon) | stops (`isStunned`) |
| slow | `slow(e, s, factor)` (0.4 = 60% slow) | `modifier_debug_slow` (a flat 50%) | `speedFactor` |
| root | `root(e, s)` | `MODIFIER_STATE_IMMOBILIZED` | speed 0 |
| silence | `silence(e, s)` | `MODIFIER_STATE_SILENCED` | mobs don't cast; pair it with a short slow if it should show |
| disarm | `disarm(e, s)` | `modifier_citadel_disarmed` | holds attacks (`isDisarmed`) |
| taunt | `taunt(e, onto, s)`, `endTaunt(e)` | none | `pickTarget` returns the taunter first (Duel) |
| haste | `haste(e, s)` | `modifier_speed_boost` via `giveEntityModifier` (`player.holdModifier` refuses it) | none: mobs keep their speed |
| lift | `lift(e, s)` | none | floats and is stunned (Tornado, Earth Spike) |
| push | `push(e, velocity, s)` | none | slides (Deafening Blast, hook drags) |
| any modifier state | `holdFor(e, 'MODIFIER_STATE_...', s)` | overlapping holds extend | none |
| dispel | `cleanse(e)` | releases the mod's holds | ends stun, slows, root, disarm |

## What doesn't work (don't promise it)

- **No API removes a game modifier.** `cleanse` can't end a
  `modifier_citadel_stunned` already given; it runs out on its own.
- **Pushes and lifts move mobs only.** A hero is held with a short `stun`
  instead (Meat Hook, Dream Coil).
- **The mod's own heroes ignore silence and the mod's stun records:** their
  spells come from watched keys, and `heroes/simple.tsx` doesn't check
  status. Only matters if players ever fight players.
- `modifier_debug_slow` is a fixed 50% for heroes, whatever `factor` says.

## Showing it

Dota debuffs have particles. Use `Marks` (`core/dotafx.ts`):
`const frosted = new Marks(dotaOnly('particles/.../x_debuff.vpcf'))`, then
`frosted.mark(entity, position, until)` each time the debuff lands
(marking again extends it), and clear it in the spell's `died`/`dispose`.
For a one-off: `play(fx, t.position, { parent: t.entity, seconds })`.

## Reading health

`vitals(entity)` (`heroes/common.ts`) gives `{ health, max }` for players and
mobs (missing-health spells: Reaper's Scythe). `player.heal` heals players
only; there's no mob heal. `alliedHeroes(team, center, radius)` finds the
team's players (heals, buffs).

## Checks

The self-test logs damage, not disables. To see one work, watch mobs in
game (`/mobs N` or the lane creeps at mid), or add an `[selftest]` log of
`isStunned`/`speedFactor` after the cast. The cinema's battle has its own
stun and lift (puppets aren't units): `cinema` skill.
