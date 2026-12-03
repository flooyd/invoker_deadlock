---
name: port-dota-ability
description: Decide how a Dota ability's mechanics translate into this Deadlock mod — unit-target vs point vs no-target, trees, mana, illusions, invisibility, channels, transformations, auras — before writing it. Use when starting any Dota hero's kit or an ability whose Dota mechanic has no direct Deadlock equivalent.
---

# Porting a Dota ability

The user wants abilities that **look and work like Dota**. A Sprout that is
"a red flash at the crosshair" is wrong; it must be a ring of trees. Start
with what the ability *does* in Dota, then map each part:

| Dota | Here |
|---|---|
| unit target | `pickTarget(ctx, range, tolerance)`: the enemy under the crosshair, else the nearest to the aim line. Return a reason if none. |
| point target | `groundPoint(ctx, range)`: the floor at the crosshair, clamped to range |
| no target, around self | `inRadius(ctx.team, ctx.pawn.position, r)` |
| vector / skillshot | `ctx.aim(range).dir`, an `addTicker` that moves it, `floorAt` for the ground |
| channel | `ctx.hero.channel` (holds movement; other keys break it) |
| toggle | state + `frame` + `note('ON')` (Rot) |
| passive | `passive: true` + hooks (`modifyAttack`, `incoming`, `cooldownScale`) |
| mana | none; turn mana effects into cooldown effects (Arcane Aura → cooldownScale) |
| trees | solid props: `model({ resource: fir_tree_01, scale: 0.36, solid: true }, seconds)` (Sprout) |
| summons | `spawnUnit` + a kind with `look: dotaPuppet(...)` |
| becoming another unit | `swapModel` + `setAttackAnims` (Primal Split) |
| controllable split units | AI-driven allies via `spawnUnit({ owner })`; you control the main one |
| blink / teleport | `player.teleport` |
| invulnerable / banished | `player.freeze(true)` + `incoming → 0` + `look.setAlpha` |
| stun, root, silence, slow, disarm | `core/status.ts` (`status-effects`); mobs don't cast, so a silence on a mob is also a short slow |
| taunt (Duel, Berserker's Call) | `taunt(mob, onto, s)`: the mob AI attacks only the taunter; a hero target is rooted and silenced instead |
| dispel (Press The Attack) | `cleanse(entity)`: ends the mod's own disables; game modifiers already given can't be removed |
| movement speed bonus | `haste(entity, s)` (Deadlock's speed boost), refreshed from `frame` while it should last |
| hex | a prop model (`createModel`, SetParent onto the unit) and the unit's look hidden, plus disarm, silence and a slow (Lion's Hex, `models/props_gameplay/frog.vmdl`) |
| heal allies | `alliedHeroes(team, center, r)` and `player.heal`; mobs can't be healed |
| missing-health damage | `vitals(target)` (Reaper's Scythe) |
| damage by direction (Bristleback) | `incoming` hook: compare the attacker's direction with the facing |
| mana drain, mana burn | cooldown refunds or penalties (Mana Drain takes 1 s off his other cooldowns a second) |
| leash / tether | ticker that checks distance and snaps (Dream Coil) |
| pull / drag | `push` on mobs each tick toward the caster plus a short `stun`; heroes are held by the stun |
| damage over time | ticker that `hurt`s every 0.5 s while `findTarget` still finds it |
| global range | large ranges are fine (Wrath of Nature 6000, Teleportation 12000) |

Then:

1. Pick the Dota particle for each visible part (`dota-particles`) and its
   control points (`cpinfo.mjs`).
2. Pick the cast animation from `dotaModels.<hero>.sequences`
   (`dota-hero-data`).
3. Pick Dota's own sounds (`dota-sounds`), with a Deadlock fallback only
   where Dota has none (`deadlock-sounds`; borrowed Deadlock sounds need
   their heroes in `precacheHeroes`).
4. Write it as a SimpleSpell (`hero-runtime`), with `hurt(..., 'Label')` on
   every damage.
5. Type-check, run `node scripts/particles.mjs --code`,
   `node scripts/dotasounds.mjs` and `node scripts/sounds.mjs`, then the
   self-test (`selftest`). Tell the user to restart with `.\play.ps1`.
6. Give the cinema's battle the same ability (`cinema`, `cinema/moves.ts`).

Things the self-test can't show (no renderer): whether a particle is visible
and sized right, whether a hero gets stuck in Sprout's trees. Say so, and ask
the user to look.
