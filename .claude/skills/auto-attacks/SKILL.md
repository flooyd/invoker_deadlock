---
name: auto-attacks
description: Give a hero its Dota auto attack — melee swings with the attack animation, or a Dota projectile from the model's hand — and tune pace, damage, range or on-hit effects. Use when an attack shoots the stock gun, flies from the chest, has no animation, misses in melee, or a hero needs crits or attack modifiers.
---

# Auto attacks

A simple hero gets one automatically. `simpleHero` uses
`attack: dotaAttack(model)` unless the hero sets `attack` itself. `null`
keeps the stock gun.

## Data

`heroes/attacks.gen.ts` holds each hero's Dota numbers (melee, damage, rate,
point, range, projectile, projectileSpeed). It comes from Dota's
`npc_dota_hero_<x>.txt` (see `dota-hero-data`):

```
node scripts/attacks.mjs              every hero model in the catalogue
node scripts/attacks.mjs puck pudge   just these
```

`build.mjs` runs it, and also imports the projectile particle (see
`dota-particles`). A hero whose Dota file is named unlike its model folder
needs an `npcName` entry in `scripts/attacks.mjs` (`witchdoctor:
'witch_doctor'`, `tiny_01: 'tiny'`), or it is skipped and gets no attack.

## How core/attack.ts turns that into a Deadlock attack

| | Ranged | Melee |
|---|---|---|
| interval | BAT × 0.25 | BAT × 0.36 |
| wind-up | min(0.22, attack point) | min(0.3, attack point) |
| damage | (min+max)/2 + primary attribute | × 1.5 |
| reach | 3500, speed Dota × 2.9 | 190, 60° arc |

- **Animation.** The catalogue's `attacks` (from ACT_DOTA_ATTACK
  sequences) alternate, played at point/windup speed so the hit lands on the
  swing.
- **Ranged launch point.** Markers parented to `attach_attack1/2`
  (`HandPoints`); falls back to the chest.
- **Melee target.** The crosshair target in reach, else the nearest enemy in
  the arc. `Abrams.Melee.Swing`, then `melee_impact_heavy` on a hit.
- Melee heroes should sit on `hero_atlas` (Abrams): a brawler's body and
  hitboxes.

## Changing an attack

```ts
attack: dotaAttack('brewmaster', { damage: 80, interval: 0.55, hitFx: declare('...') })
```

From spells, through the runtime (see `hero-runtime`):

- `modifyAttack(amount, target, ctx)`: crits and bonus damage (Drunken
  Brawler).
- `attackHit(target, ctx)`: on-hit effects.
- `hero.holdAttack(until)`: no attacking during a channel or Phase Shift.
- `hero.setAttackAnims(anims)`: another model's swings (Primal Split).

## Checking

- The self-test fires two attacks per hero before its spells. Look for
  `[selftest] dmg <hero> Attack: N hits`; melee heroes get the brute in
  reach.
- In game the projectile should leave the hand, not the chest. If it leaves
  the chest, the model has no `attach_attack1/2`. List the model's
  attachments from its kv3 (`modlock kv3` on the compiled `.vmdl_c`), and pass
  the right names in `attachments` to `dotaAttack(model, { attachments })`.
- The stock gun must not fire. `applyHud` blocks the attack button and hides
  `ammo`; if it fires, the hero's `watch` is missing `Buttons.attack`.
