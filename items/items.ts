// Dota's items: the actives that change fights, with Dota's particles,
// sounds and icons, numbers from Dota (7.3x, the items' own levels). Each is
// used by its key (items/index.ts) and has its own cooldown.
//
//   Blink Dagger      teleport to the crosshair, up to 1200; not within 3 s of a hit from an enemy hero
//   Black King Bar    6 s spell immunity: no spell damage, no stun, slow, root, silence or disarm
//   Force Staff       pushes you 600 forward
//   Eul's Scepter     lifts the enemy at the crosshair into a cyclone for 2.5 s; 50 damage as it lands
//   Shiva's Guard     a wave of frost 900 around you: 200 damage, 40% slow for 4 s
//   Scythe of Vyse    turns the enemy at the crosshair into a pig for 3.5 s (no attacks, no spells, slow)
//   Dagon (level 5)   800 damage to the enemy at the crosshair, a beam from you
//   Refresher Orb     every hero and item cooldown back at once
//
// No mana: costs and cooldowns are Dota's. What differs: Black King Bar
// doesn't grow you, Eul's lifts only (a hero is held by a stun), Force
// Staff pushes only yourself.
import { after, createModel, fireInput, holdModifierState, Layers, type Player, trace, type Vector, type WorldObject } from 'modlock'

import { floorAt } from '../core/aim'
import { dotaSound } from '../core/dotasound'
import { dotaFx, dotaOnly, play, playIf } from '../core/dotafx'
import { addTicker, declare, sound, warnOnce } from '../core/effects'
import { lookOnPawn, setEntityAlpha } from '../core/look'
import { add, flat, forward, scale, sub } from '../core/math'
import { dotaScale } from '../core/models.gen'
import { resident } from '../core/resident'
import { disarm, lift, silence, slow, spellImmune, stun } from '../core/status'
import { findTarget, inRadius, type Target } from '../core/targeting'
import { groundPoint, pickTarget } from '../heroes/common'
import { hurt, type SpellContext } from '../heroes/spell'
import { dotaItemIcon } from '../hud/icons'
import { unitOf } from '../mobs/ai'

/** ItemContext is a SpellContext plus what items reach beyond a spell (Refresher Orb). */
export interface ItemContext extends SpellContext {
  /** refresh ends every cooldown of the hero's and the other items'. */
  refresh(): void
  /** hitBy is when an enemy hero last hurt the holder (Blink Dagger waits 3 s). */
  readonly hitAt: number
}

export interface ItemDef {
  readonly id: string
  readonly name: string
  /** cost is Dota's gold, taken in souls when /items cost is on. */
  readonly cost: number
  readonly cooldown: number
  readonly color: string
  readonly icon?: string
  readonly short: string
  /** use does it: true, or why it couldn't (no cooldown starts). */
  use(ctx: ItemContext): true | string
}

const FX = {
  blinkOut: dotaFx('particles/items_fx/blink_dagger_start.vpcf', 'particles/abilities/blink/blink_start.vpcf'),
  blinkIn: dotaOnly('particles/items_fx/blink_dagger_end.vpcf'),
  bkb: dotaOnly('particles/items_fx/black_king_bar_avatar.vpcf'),
  force: dotaOnly('particles/items_fx/force_staff.vpcf'),
  cyclone: dotaOnly('particles/items_fx/cyclone.vpcf'),
  shiva: dotaOnly('particles/items2_fx/shivas_guard_active.vpcf'),
  shivaHit: dotaOnly('particles/items2_fx/shivas_guard_impact.vpcf'),
  sheep: dotaOnly('particles/items_fx/item_sheepstick.vpcf'),
  dagon: dotaOnly('particles/items_fx/dagon.vpcf'),
  refresher: dotaOnly('particles/items2_fx/refresher.vpcf'),
}
const SOUND = {
  blink: dotaSound('DOTA_Item.BlinkDagger.Activate', ''),
  bkb: dotaSound('DOTA_Item.BlackKingBar.Activate', ''),
  force: dotaSound('DOTA_Item.ForceStaff.Activate', ''),
  cyclone: dotaSound('DOTA_Item.Cyclone.Activate', ''),
  shiva: dotaSound('DOTA_Item.ShivasGuard.Activate', ''),
  sheep: dotaSound('DOTA_Item.Sheepstick.Activate', ''),
  dagon: dotaSound('DOTA_Item.Dagon.Activate', ''),
  dagonHit: dotaSound('DOTA_Item.Dagon5.Target', ''),
  refresher: dotaSound('DOTA_Item.Refresher.Activate', ''),
}
const pig = declare('models/props_gameplay/pig.vmdl')

const blink: ItemDef = {
  id: 'blink',
  name: 'Blink Dagger',
  cost: 2250,
  cooldown: 15,
  color: '#9fd3ff',
  icon: dotaItemIcon('blink'),
  short: 'Teleport to the crosshair (1200). Not within 3 s of a hit from an enemy hero.',
  use(ctx) {
    if (ctx.now - ctx.hitAt < 3) return 'Blink Dagger: hurt by a hero'
    const to = floorAt(groundPoint(ctx, 1200), 120, 400) ?? groundPoint(ctx, 1200)
    const from = ctx.pawn.position
    play(FX.blinkOut, from, { seconds: 2 })
    sound(ctx.pawn.entity, SOUND.blink)
    const d = flat(sub(to, from))
    const yaw = Math.hypot(d.x, d.y) > 1 ? (Math.atan2(d.y, d.x) * 180) / Math.PI : ctx.pawn.eyeAngles.yaw
    ctx.player.teleport(add(to, { x: 0, y: 0, z: 8 }), { pitch: 0, yaw, roll: 0 })
    playIf(FX.blinkIn, to, { seconds: 2 })
    return true
  },
}

const bkb: ItemDef = {
  id: 'bkb',
  name: 'Black King Bar',
  cost: 4050,
  cooldown: 70,
  color: '#e8c25a',
  icon: dotaItemIcon('black_king_bar'),
  short: '6 s spell immunity: no spell damage, stuns, slows, roots, silences or disarms.',
  use(ctx) {
    spellImmune(ctx.pawn.entity, 6)
    playIf(FX.bkb, ctx.pawn.position, { parent: ctx.pawn.entity, seconds: 6 })
    sound(ctx.pawn.entity, SOUND.bkb)
    return true
  },
}

const force: ItemDef = {
  id: 'force',
  name: 'Force Staff',
  cost: 2200,
  cooldown: 19,
  color: '#7fe0a0',
  icon: dotaItemIcon('force_staff'),
  short: 'Pushes you 600 the way you face.',
  use(ctx) {
    // A dash: carried 600 over 0.4 s with move() each tick (a launch
    // velocity didn't carry a bot), stopping at a wall, keeping to the floor.
    const yaw = ctx.pawn.eyeAngles.yaw
    const dir = forward({ pitch: 0, yaw, roll: 0 })
    const from = ctx.pawn.position
    const player = ctx.player
    const self = ctx.pawn.entity
    const start = ctx.now
    let at = from
    addTicker((t) => {
      const k = Math.min(1, (t - start) / 0.4)
      const want = add(from, scale(dir, 600 * k))
      const chest = { x: 0, y: 0, z: 50 }
      const wall = trace({ start: add(at, chest), end: add(want, chest), layers: Layers.solid, exclude: Layers.npc | Layers.player, ignore: [self] })
      if (wall) return false
      at = floorAt(add(want, { x: 0, y: 0, z: 40 }), 0, 200) ?? { ...want, z: at.z }
      player.move(at, { pitch: 0, yaw, roll: 0 })
      return k < 1
    })
    playIf(FX.force, ctx.pawn.position, { parent: ctx.pawn.entity, seconds: 1 })
    sound(ctx.pawn.entity, SOUND.force)
    return true
  },
}

const euls: ItemDef = {
  id: 'euls',
  name: "Eul's Scepter",
  cost: 2625,
  cooldown: 23,
  color: '#bfe6ff',
  icon: dotaItemIcon('cyclone'),
  short: 'The enemy at the crosshair is swept into a cyclone for 2.5 s; 50 damage as it lands.',
  use(ctx) {
    const t = pickTarget(ctx, 575)
    if (!t) return 'No enemy for the cyclone'
    if (t.kind === 'mob') lift(t.entity, 2.5)
    else stun(t.entity, 2.5)
    playIf(FX.cyclone, t.position, { parent: t.entity, seconds: 2.5 })
    sound(t.entity, SOUND.cyclone)
    const team = ctx.team
    const player = ctx.player
    after(2.5, () => findTarget(team, t.entity) && hurt(player, t.entity, 50, "Eul's Scepter"))
    return true
  },
}

const shiva: ItemDef = {
  id: 'shiva',
  name: "Shiva's Guard",
  cost: 5175,
  cooldown: 30,
  color: '#a8d8ff',
  icon: dotaItemIcon('shivas_guard'),
  short: 'A wave of frost 900 around you: 200 damage and a 40% slow for 4 s.',
  use(ctx) {
    const at = ctx.pawn.position
    playIf(FX.shiva, at, { points: { 1: { x: 900, y: 1, z: 1200 } }, seconds: 3 })
    sound(ctx.pawn.entity, SOUND.shiva)
    const team = ctx.team
    const player = ctx.player
    // The wave goes out at about 1200 a second: each enemy is hit as it reaches them.
    for (const t of inRadius(team, at, 900)) {
      const d = Math.hypot(t.position.x - at.x, t.position.y - at.y)
      after(d / 1200, () => {
        if (!findTarget(team, t.entity)) return
        hurt(player, t.entity, 200, "Shiva's Guard")
        slow(t.entity, 4, 0.6)
        playIf(FX.shivaHit, t.position, { parent: t.entity, seconds: 2 })
      })
    }
    return true
  },
}

/** hidden: the look under a pig, by entity, and how to show it again. */
const pigs = new Map<number, { model?: WorldObject; restore: () => void; until: number }>()

function hideLook(entity: number): () => void {
  const look = lookOnPawn(entity)
  if (look) {
    look.setAlpha(0)
    return () => look.setAlpha(255)
  }
  const puppet = unitOf(entity)?.puppet?.entity
  if (puppet !== undefined) {
    setEntityAlpha(puppet, 0)
    return () => setEntityAlpha(puppet, 255)
  }
  setEntityAlpha(entity, 0)
  holdModifierState(entity, 'MODIFIER_STATE_DO_NOT_DRAW_MODEL', true)
  return () => {
    setEntityAlpha(entity, 255)
    holdModifierState(entity, 'MODIFIER_STATE_DO_NOT_DRAW_MODEL', false)
  }
}

function unpig(entity: number): void {
  const p = pigs.get(entity)
  if (!p) return
  pigs.delete(entity)
  p.model?.remove()
  p.restore()
}

const sheepstick: ItemDef = {
  id: 'sheepstick',
  name: 'Scythe of Vyse',
  cost: 5200,
  cooldown: 20,
  color: '#d9a7ff',
  icon: dotaItemIcon('sheepstick'),
  short: 'The enemy at the crosshair becomes a pig for 3.5 s: no attacks, no spells, slow.',
  use(ctx) {
    const t: Target | undefined = pickTarget(ctx, 800)
    if (!t) return 'No enemy to turn into a pig'
    const seconds = 3.5
    unpig(t.entity)
    disarm(t.entity, seconds)
    silence(t.entity, seconds)
    slow(t.entity, seconds, 0.5)
    playIf(FX.sheep, t.position, { seconds: 2 })
    sound(t.entity, SOUND.sheep)
    const entry = { until: ctx.now + seconds, restore: () => {} } as { model?: WorldObject; restore: () => void; until: number }
    if (resident(pig)) {
      const model = createModel({ resource: pig, position: t.position, facing: { pitch: 0, yaw: 0, roll: 0 }, scale: dotaScale * 1.6 })
      const e = model?.entity()
      if (model && e !== undefined && fireInput(e, 'SetParent', { text: '!activator' }, t.entity)) {
        entry.model = model
        entry.restore = hideLook(t.entity)
      } else model?.remove()
    } else warnOnce(`${pig} is not loaded: run node scripts/particles.mjs --code and restart`)
    pigs.set(t.entity, entry)
    after(seconds, () => {
      if (pigs.get(t.entity) === entry) unpig(t.entity)
    })
    return true
  },
}

const dagon: ItemDef = {
  id: 'dagon',
  name: 'Dagon',
  cost: 7550,
  cooldown: 15,
  color: '#ff8a5c',
  icon: dotaItemIcon('dagon_5'),
  short: 'A beam to the enemy at the crosshair (800 range): 800 damage.',
  use(ctx) {
    const t = pickTarget(ctx, 800)
    if (!t) return 'No enemy for Dagon'
    const chest: Vector = add(t.position, { x: 0, y: 0, z: 50 })
    playIf(FX.dagon, add(ctx.pawn.position, { x: 0, y: 0, z: 60 }), { points: { 1: chest, 2: { x: 800, y: 0, z: 0 } }, seconds: 1.5 })
    sound(ctx.pawn.entity, SOUND.dagon)
    sound(t.entity, SOUND.dagonHit)
    hurt(ctx.player, t.entity, 800, 'Dagon')
    return true
  },
}

const refresher: ItemDef = {
  id: 'refresher',
  name: 'Refresher Orb',
  cost: 5000,
  cooldown: 180,
  color: '#7fffd4',
  icon: dotaItemIcon('refresher'),
  short: "Every one of your hero's and items' cooldowns ends.",
  use(ctx) {
    ctx.refresh()
    playIf(FX.refresher, ctx.pawn.position, { parent: ctx.pawn.entity, seconds: 2 })
    sound(ctx.pawn.entity, SOUND.refresher)
    return true
  },
}

export const items: readonly ItemDef[] = [blink, bkb, force, euls, shiva, sheepstick, dagon, refresher]

/** itemById finds an item by id or name ("blink", "black king bar", "bkb"). */
export function itemById(words: string): ItemDef | undefined {
  const w = words.trim().toLowerCase().replace(/['’]/g, '')
  const alias: Record<string, string> = { dagger: 'blink', 'black king bar': 'bkb', 'force staff': 'force', 'euls scepter': 'euls', euls: 'euls', eul: 'euls', cyclone: 'euls', shivas: 'shiva', 'shivas guard': 'shiva', 'scythe of vyse': 'sheepstick', scythe: 'sheepstick', hex: 'sheepstick', 'refresher orb': 'refresher' }
  const id = alias[w] ?? w
  return items.find((i) => i.id === id || i.name.toLowerCase().replace(/['’]/g, '') === w)
}

/** forgetItemEffects ends pigs (a hero leaving, a new world). */
export function forgetItemEffects(): void {
  for (const e of [...pigs.keys()]) unpig(e)
}

export type { Player }
