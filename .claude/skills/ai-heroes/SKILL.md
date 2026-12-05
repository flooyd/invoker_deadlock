---
name: ai-heroes
description: AI heroes (bots that play the mod's heroes with their real kits), the live rematch of cinema battles, /enemies and /allies, and Dota items (/buy). Use when an AI hero misbehaves (stands, falls, spams, never casts), when adding an item, when a hand-written hero needs an AI kit, or when testing any of these headless.
---

# AI heroes and Dota items

| File | What |
|---|---|
| `bots/hero.ts` | `AiHero`: a bot (`addBot`) wearing the hero's `Look`, running the hero's own `HeroInstance`, driven by a brain |
| `bots/rematch.ts` | `/rematch [join] [heroes]`: the last `/cinema epic`/`10`/`roshan` fought for real |
| `bots/enemies.ts` | `/enemies`, `/allies`, `/bots off`: AI heroes that respawn, with two random items each |
| `bots/match.ts`, `world/lanes.ts`, `world/lanes.gen.ts` | `/match`: the 6v6 on the three lanes; a `LaneRoute` (the `route` option) keeps each AI hero to its lane |
| `items/items.ts` | the Dota items (`ItemDef`: id, name, cost, cooldown, icon, `use(ctx)`) |
| `items/index.tsx` | inventories, item keys, `/buy` `/sell` `/items`, the HUD row, `aiItems` |
| `core/hits.ts` | `dealDamage` and hit filters: the mod's own hits (spells, unit blows, Roshan) |

## How an AI hero plays

- **Kit.** `HeroDefinition.ai` (`heroes/hero.ts`): spells to press (`press`,
  a key bit) or to command (`command`, Invoker's `cast EEW`), each with a
  `cooldown` and `ultimate`, plus `melee` and `range`. `simpleHero` fills it
  from its spells; a hand-written hero (Invoker) writes its own. A hero
  without `ai` stands and attacks only.
- **Brain** (`AiHero.think`, every frame): pick a foe (heroes within
  `hunt`, mobs within 1100, never lane creeps), walk (`player.drive`:
  facing, forward, left), hold Fire in reach (`instance.input` with
  `Buttons.attack`), cast every 1.5-2.5 s within 700 (melee) or 1100,
  each spell paced by its own cooldown even with `/cooldowns off`.
- **Aim.** `ctx.aim` traces from the bot's eyes to the foe's chest, so
  `pickTarget`, `groundPoint` and skillshots all go at the foe. The bot's
  own camera doesn't matter.
- **Edge guard.** A step whose floor drops away is cancelled unless the
  goal is below: heroes fell off the bridge's sides before it.
- **Lanes** (`route`, `/match`). With a `route` the hero walks `route.goal`
  instead of to its spot, fights only foes `route.fights` allows (near its
  lane, not deep in the enemy half) and nobody while `route.fleeing` (under
  30% health: home, healed there). The lane curves are the map's
  `lane_marker_path` entities (`node scripts/lanes.mjs` rereads them after a
  map update).
- **Hits.** `main.ts` passes AI heroes their `incoming`/`outgoing`/`damaged`.
- **Lifecycle.** `respawns: false` (a rematch): the bot leaves 2.5 s after
  it dies, before Deadlock respawns it (it used to come back and fight on).

## Pitfalls (each was a real breakage)

- **The mod's own `damage()` never reaches `onDamage`** (NOTES.md, API
  facts). Anything that must see every hit (the Aegis, rematch toughness,
  Black King Bar, Blink's 3 s) is a hit filter in `core/hits.ts`, and new
  code deals damage with `dealDamage` (`hurt` already does). Self-costs
  (Rot, Mist Coil) call `damage()` directly.
- **Fights were over in 4 s.** Dota numbers against Deadlock health (about
  750): rematch heroes take 40% of each hit (`rematchToughness`), Roshan 50%
  in his rematch, and `AiHero.engage` staggers the spells (ultimates 10-16 s).
- **Cooldowns off means items every second.** `/cooldowns off` (the
  default) turns off the shared `Cooldowns`; AI inventories are `strict`.
- **A launch velocity doesn't carry a bot** (`setVelocity`, or `teleport`
  with a velocity). Force Staff is a dash of `player.move` each tick, its
  wall check on `Layers.solid` without NPCs and players.

## Adding an item

1. An `ItemDef` in `items/items.ts` with Dota's cost, cooldown and numbers
   in the header, `dotaItemIcon('<cdn name>')` (the name in
   `cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/items/`),
   Dota's particle (`dotaOnly`/`dotaFx`, control points from
   `scripts/cpinfo.mjs`) and sound (`DOTA_Item.<Name>.Activate`).
2. Add it to `items`, an alias in `itemById`, and a rule in `aiItems`.
3. `node scripts/icons.mjs`, `node scripts/particles.mjs --code`,
   `node scripts/dotasounds.mjs`, `node scripts/sounds.mjs` (0 missing),
   `modlock build`, then `itemstest`. Restart `.\play.ps1` (precache).

## Tests (headless, `live-session` first)

```
modlock dev --no-game --watch=false -- rematchtest          # a 2v2 on the bridge
modlock dev --no-game --watch=false -- rematchtest roshan   # Invoker and three vs Roshan, the Dire ambush
modlock dev --no-game --watch=false -- enemiestest          # two allies, two enemies, with items
modlock dev --no-game --watch=false -- itemstest            # every item at a brute
modlock dev --no-game --watch=false -- matchtest [mid]      # /match with a stand-in: bot limit, each hero every 10 s for 180 s
```

Stop each with `timeout`. They log each AI hero every few seconds
(`describe()`: state, health, position, foe, casts) and the damage per
spell. Look for heroes leaving z (falling), `casts 0` (never casting),
`frame error`, and fights shorter than ~15 s.
