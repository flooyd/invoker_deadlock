---
name: add-spell
description: Write or fix a spell/ability (damage, areas, projectiles, stuns, summons, ground effects) with the mod's building blocks, and verify its damage. Use when implementing a Dota ability, fixing "this does no damage", or tuning spells.
---

# Writing a spell

A spell is a plain object (`Spell` in `heroes/spell.ts`):

```ts
export const thing: Spell = {
  id: 'thing', name: 'Thing', short: 'one line for /combos', cooldown: 12, color: '#7fd3ff',
  icon: dotaIcon('puck_illusory_orb'),          // HUD picture, compiled locally by scripts/icons.mjs (never a web URL)
  anim: 'cast_ability_1', animSeconds: 0.6,   // model sequence played when it goes off
  cast(ctx) {                                  // ctx: player, pawn, team, now, aim(range), playAnim
    // ...
    return true                                // or 'Reason': shown on the HUD, no cooldown
  },
}
```

For a Dota hero, write a `SimpleSpell` (`heroes/simple.tsx`): the same
object plus `ctx.hero` and hooks for channels, toggles, passives and recasts
(`hero-runtime` skill). Use Dota's own particles through `dotaFx(path,
fallback)` and `play(...)` (`dota-particles`). Map the Dota mechanic first
(`port-dota-ability`). Every folder in `heroes/` except `invoker/` is a
worked example: `furion`, `puck`, `brewmaster`, `pudge`, `crystal_maiden`,
`sniper`, `earth_spirit`, `tiny`, `juggernaut`, `ancient_apparition`,
`necrolyte`, `legion_commander`, `bristleback`, `lion` (the last four are the
newest and most complete). For the whole standard a finished hero meets,
see `polish-hero`.

## Building blocks

| Need | Use |
|---|---|
| where the crosshair hits | `ctx.aim(range)` gives `.point`, `.dir` and `.hit` |
| floor at a point | `groundAt(p)`; for anything that moves, `floorAt(p, above, below)` (passes through bodies) |
| enemies in a circle or in areas | `inRadius(team, center, r)`, `inAreas(team, [{ at, radius }])` (core/targeting.ts) |
| damage | `hurt(ctx.player, victim, amount, 'Spell part')`, always with a label |
| something over time or moving | `addTicker(fn)` (core/effects.ts; fn returns false to stop), `after(seconds, fn)` (modlock) |
| stun, slow, root, silence, disarm, taunt, haste, push, lift, dispel | core/status.ts (`status-effects` skill) |
| a debuff's look on each unit it's on | `new Marks(dotaOnly(path))`, `.mark(entity, position, until)` (core/dotafx.ts) |
| a unit's health, missing health | `vitals(entity)` gives `{ health, max }` (heroes/common.ts) |
| allied players nearby (heals, buffs) | `alliedHeroes(team, center, r)`; `player.heal` heals players only |
| where the model's hand or mouth is | `HandPoints` (core/attack.ts) kept in `hero.state` and synced in `frame` (hero-runtime) |
| projectile | `launch` (core/projectile.ts): straight, can miss |
| unit-targeted projectile that chases and always arrives | `homing({ fx, from, target, team, speed, arrive })` (core/homing.ts); chain bounces from `arrive` (Paralyzing Cask) |
| a prop at a point (a ward, a totem) | `model({ resource: declare(path), position, facing, scale: dotaScale }, seconds)`; without `declare` it isn't precached and won't spawn |
| summon | `spawnUnit(kind, ctx.team, at, { owner, seconds, yaw })` (mobs/ai.ts); dress it with `look` (npcs-and-summons skill) |
| particle | Dota: `play(dotaFx(path, fallback), at, { points, follow, parent })` (dota-particles); Deadlock: `fx(declare(path), at, seconds, sized(radius))` (borrow-deadlock-effect) |
| unit or point target | `pickTarget(ctx, range)`, `groundPoint(ctx, range)` (heroes/common.ts) |
| sound | `sound(entity, name)`, `soundAt(obj, name)`; check names with `node scripts/sounds.mjs` (deadlock-sounds) |

## Rules learned the hard way

- **Don't use modlock's `ground()` in moving spells.** It starts inside unit
  bodies, finds nothing, and the spell stops at the first mob. That broke
  Tornado and Chaos Meteor's roll.
- **An effect on screen deals no damage by itself.** If the Dota ability
  hurts over time (a burning trail, an aura), deal that damage in code. Chaos
  Meteor's fire trail did nothing until it got `inAreas` patches.
- **Credit damage when it lands.** `hurt` reads the player's current hero at
  the moment of the hit, so a delayed spell still credits the kill after a
  respawn.
- **Keep per-frame work cheap.** A few traces per thing.

## Verify

1. `modlock build`.
2. Damage: `/dmg reset`, cast, `/dmg`. Or add the spell to the self-test and
   read its `[selftest] dmg` lines (selftest skill). Every damaging part
   should show hits; a part with 0 hits is broken.
3. Visuals can only be judged in game, so ask the user.
4. If the spell is new to a hero, give the cinema its version too: the
   hero's kit in `cinema/moves.ts` (`cinema` skill).
