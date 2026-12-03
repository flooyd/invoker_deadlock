---
name: hero-runtime
description: Write Dota-style abilities that need more than a one-shot cast — channels, toggles, passives, recasts, per-hero state, damage shields, dodges, becoming another model — with SimpleSpell hooks and ctx.hero (heroes/simple.tsx). Use when an ability channels, toggles, is passive, has a second activation, changes incoming damage, or transforms the hero.
---

# The hero runtime

Spells of simple heroes are `SimpleSpell`s. `cast(ctx)` gets `ctx.hero`, a
`HeroRuntime`. Read `heroes/simple.tsx` for the exact types; this skill is
which piece fits what.

| Dota mechanic | Use | Example |
|---|---|---|
| state between casts | `ctx.hero.state('key', () => init)` | illusory_orb (orb in flight), nature_s_call (treants) |
| channel | `ctx.hero.channel({ id, seconds, anim, tick(c), end(c, completed) })` | teleportation, dismember, freezing_field |
| toggle | state flag + `frame` + `hero.note(id, 'ON')` | rot |
| passive | `passive: true` + hooks | arcane_aura, drunken_brawler (passive part) |
| shorter cooldowns | `cooldownScale: 0.75` on a passive | arcane_aura |
| second activation | `recast: (ctx) => boolean` + `manualCooldown: true` + `hero.startCooldown` | illusory_orb's Ethereal Jaunt |
| crit, bonus on attack | `modifyAttack(amount, target, ctx)` | drunken_brawler |
| one throw changes (own projectile, bonus on that throw only) | `attackShot(ctx)` returns `{ fly, bonus, hit }` | chilling_touch |
| an animation held for a time (a spin, a channel) | `ctx.hero.look?.hold(seq, seconds, now)` (channels do it themselves); `playAnim` plays once | blade_fury |
| a Dota loop sound for as long as something lasts | `repeatSound(entity, name, fileSeconds)` returns the stop (converted loops play once) | blade_fury, ice_vortex, healing_ward |
| shield, dodge, invulnerable | `incoming(amount, hit, ctx)` returns the new amount | meat_shield, drunken_brawler, phase_shift |
| buff timer in the slot | `frame` + `hero.note(id, '6s')` | meat_shield, primal_split |
| transform | `hero.swapModel(dotaLook('x'), now)` + `hero.setAttackAnims(...)`; `undefined` restores | primal_split |
| faster or slower attacks | `hero.setAttackSpeed(1.5)`; `1` restores | take_aim (sniper) |
| charges | state `{ left, next }` + `manualCooldown` + `frame` refills + `note('2 charges')` | shrapnel (sniper) |
| no attacking for a while | `hero.holdAttack(until)` | phase_shift (channels do it themselves) |
| floating text | `hero.say(text, seconds)` | crits |
| where the hand, weapon or mouth is | a `HandPoints` kept in `hero.state` and `.sync(hero.look)` in `frame`: a marker reads its attachment only from the frame after it's made, so one made inside `cast` reads nothing | `lionHands` (finger_of_death), warpath |
| one spell changes another (heal amp, permanent bonus) | export a function from the spell that reads its state (`healAmplify`, `duelBonus`) and call it from the other | ghost_shroud, duel |
| stacks with their own timers | state `number[]` of expiry times, filtered in `frame`, `note('x5')` | warpath, viscous_nasal_goo |
| counting hits taken | `incoming` + state counter | moment_of_courage, bristleback |
| ends when the hero casts something else | `afterCast(spellId, ctx)` (runs on every spell after any cast) | shadow_walk (bounty_hunter) |
| costs the caster health, never fatal | `hurtSelf(ctx, amount)` (heroes/common.ts) | double_edge, bloodrage |
| move a unit or hero somewhere at once | `placeAt(entity, to)` (heroes/common.ts) | reality_rift, holy_persuasion's recall |
| the next blow is special, then recharges | `modifyAttack` + `hero.cooldownLeft`/`startCooldown` on a passive; `setAttackAnims` while ready | jinada |
| invisibility | `holdModifierState(pawn, 'MODIFIER_STATE_INVISIBLE_TO_ENEMY', true)` once, false to end | ghost_walk, shadow_walk |

Rules:

- **Two spell files can't export the same name as the hero.** `heroes/bristleback/index.ts` exports `bristleback`, so the passive is `bristlebackPassive`.
- **Clean up in `died` and `dispose`.** Remove looping particles, spawned
  allies and swapped models. `died` runs once per death; `dispose` runs when
  the player changes hero or the mod reloads.
- **Another key breaks a channel**, as in Dota. The channel's `end` gets
  `completed=false`, so effects must end there.
- **`cast` returns `true` or a reason.** A reason shows on the HUD and starts
  no cooldown.
- **Movement:**
  - `ctx.player.teleport(pos, ctx.pawn.eyeAngles)` blinks.
  - `ctx.player.freeze(true/false)` blocks input and damage.
  - `root`, `silence`, `stun`, `slow`, `disarm` and `push` are in
    `core/status.ts`.
- **Targeting helpers** are in `heroes/common.ts`:
  - `pickTarget(ctx, range, tolerance)` for unit-target spells;
  - `groundPoint(ctx, range)` for point spells, clamped to range;
  - `chest`, `handOf`.
- **Summons:** `spawnUnit(kinds.x, ctx.team, at, { owner: ctx.player,
  seconds, yaw })`. Remove them with `removeUnit(unitOf(entity))`. New kinds
  go in `mobs/kinds.ts` with `look: dotaPuppet('model')` (see
  `npcs-and-summons`).

A hero whose keys don't map one spell per key (Invoker) writes a whole
`HeroInstance` instead; see `heroes/hero.ts`.
