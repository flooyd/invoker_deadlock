// Dota items on Deadlock's item keys: each player has up to three, on
// whichever of Item 1 (Z), Item 2 (X) and Item 4 (V) their hero leaves free
// (Invoker casts on Z and X, so his one item is on V; a hero with a fifth
// spell on V has Z and X). Item 3 (C) stays the look-around key.
//
//   /buy blink        the first free slot (names: bkb, force, euls, shiva, scythe, dagon, refresher)
//   /sell blink       frees its slot
//   /items            what there is and what it costs; /items cost on|off
//
// Costs are Dota's gold in souls, but buying is free while /items cost is off
// (the default, like /cooldowns: everything is being tried out). Items stay
// when the hero changes, moving to the new hero's free keys.
import { Buttons, type Child, type DamagedEvent, type Pawn, type Player, pawns } from 'modlock'

import { now } from '../core/clock'
import { cooldownRules } from '../core/cooldowns'
import { addHitFilter } from '../core/hits'
import type { HeroContext, HeroDefinition, HeroInstance } from '../heroes/hero'
import { Slot } from '../hud/hud'
import { type ItemContext, type ItemDef, itemById, items } from './items'

export { forgetItemEffects } from './items'

const itemKeys: readonly { key: bigint; name: string }[] = [
  { key: Buttons.item1, name: 'Z' },
  { key: Buttons.item2, name: 'X' },
  { key: Buttons.item4, name: 'V' },
]

/** itemCost: buying takes souls only while on (/items cost on). */
export const itemCost = { on: false }

/**
 * ItemCooldowns follow /cooldowns (off while tuning) for players; an AI
 * hero's (strict) always run, or it would use an item every second.
 */
class ItemCooldowns {
  private readonly ends = new Map<string, number>()
  strict = false

  remaining(id: string): number {
    if (cooldownRules.off && !this.strict) return 0
    return Math.max(0, (this.ends.get(id) ?? 0) - now())
  }

  start(id: string, seconds: number): void {
    this.ends.set(id, now() + seconds)
  }

  reset(): void {
    this.ends.clear()
  }
}

interface Inventory {
  /** held, by slot (the hero's free keys, in order). */
  held: (ItemDef | undefined)[]
  readonly cooldowns: ItemCooldowns
  hitAt: number
}

const inventories = new Map<number, Inventory>()

function inventoryOf(player: Player): Inventory {
  let inv = inventories.get(player.slot)
  if (!inv) {
    inv = { held: [], cooldowns: new ItemCooldowns(), hitAt: -Infinity }
    inventories.set(player.slot, inv)
  }
  return inv
}

/** keysFor are the item keys a hero leaves free. */
function keysFor(def: HeroDefinition): typeof itemKeys {
  return itemKeys.filter((k) => (def.buttons & k.key) === 0n)
}

/** itemButtons are every item key (main.ts watches and withholds them). */
export const itemButtons = itemKeys.reduce((b, k) => b | k.key, 0n)

/** buy puts an item in the first free slot; the reply. */
export function buy(player: Player, def: HeroDefinition, words: string): string {
  const item = itemById(words)
  if (!item) return `No item "${words}". Items: ${items.map((i) => i.id).join(', ')}`
  const inv = inventoryOf(player)
  const keys = keysFor(def)
  if (!keys.length) return `${def.name} has no free item key`
  if (inv.held.some((h) => h?.id === item.id)) return `You already have ${item.name}`
  const slot = keys.findIndex((_, i) => !inv.held[i])
  if (slot < 0) return `Your item keys are full (${keys.map((k) => k.name).join(' ')}): /sell <item> first`
  if (itemCost.on) {
    if (!player.adjustSouls(-item.cost)) return `${item.name} costs ${item.cost} souls`
  }
  inv.held[slot] = item
  return `${item.name} on ${keys[slot].name}: ${item.short}`
}

export function sell(player: Player, words: string): string {
  const inv = inventoryOf(player)
  const item = itemById(words)
  const i = inv.held.findIndex((h) => h && (h.id === item?.id))
  if (i < 0) return `You have no ${words}`
  const sold = inv.held[i]!
  inv.held[i] = undefined
  if (itemCost.on) player.adjustSouls(Math.floor(sold.cost / 2))
  return `${sold.name} sold${itemCost.on ? ` for ${Math.floor(sold.cost / 2)} souls` : ''}`
}

export function itemList(): string[] {
  return items.map((i) => `${i.name} (${i.id}, ${i.cost}, ${i.cooldown}s): ${i.short}`)
}

/**
 * itemsInput uses the items on the keys pressed. The hero's own keys come
 * first (keysFor leaves them out), so nothing is pressed twice.
 */
export function itemsInput(player: Player, def: HeroDefinition, instance: HeroInstance, ctx: HeroContext, pressed: bigint, say: (text: string) => void): void {
  const inv = inventoryOf(player)
  keysFor(def).forEach((k, i) => {
    if (!(pressed & k.key)) return
    const item = inv.held[i]
    if (!item) return
    const left = inv.cooldowns.remaining(item.id)
    if (left > 0) return say(`${item.name}: ${left.toFixed(1)}s`)
    const ictx: ItemContext = {
      ...ctx,
      team: ctx.pawn.team,
      playAnim: () => {},
      hitAt: inv.hitAt,
      refresh: () => {
        instance.command?.(ctx, 'refresh')
        inv.cooldowns.reset()
      },
    }
    const done = item.use(ictx)
    if (done !== true) return say(done)
    // Refresher's own cooldown starts after it refreshed everything.
    inv.cooldowns.start(item.id, item.cooldown)
  })
}

/** ItemBar is the items row over the hero's bar, bottom right. */
export function ItemBar({ player, def }: { player: Player; def: HeroDefinition }): Child {
  const inv = inventories.get(player.slot)
  if (!inv || !inv.held.some((h) => h)) return null
  const keys = keysFor(def)
  return (
    <panel style={{ flow: 'right', horizontalAlign: 'right', verticalAlign: 'bottom', margin: [0, 40, 160, 0] }}>
      {keys.map((k, i) => {
        const item = inv.held[i]
        return item ? <Slot keyName={k.name} name={item.name} color={item.color} cooldown={inv.cooldowns.remaining(item.id)} icon={item.icon} /> : null
      })}
    </panel>
  )
}

// Blink Dagger waits 3 s after a hit from an enemy hero: the mod's own hits
// (core/hits.ts) and the game's (itemsDamaged).
const heroEntity = (entity: number | undefined): Pawn | undefined => (entity === undefined ? undefined : pawns().find(({ pawn }) => pawn.entity === entity)?.pawn)

function noteHit(victim: number, attacker: number | undefined): void {
  const a = heroEntity(attacker)
  if (!a) return
  for (const { player, pawn } of pawns()) {
    if (pawn.entity !== victim || pawn.team === a.team) continue
    inventoryOf(player).hitAt = now()
  }
}

addHitFilter((victim, amount, attacker) => {
  noteHit(victim, attacker)
  return amount
})

export function itemsDamaged(hit: DamagedEvent): void {
  noteHit(hit.victim, hit.attacker)
}

/** giveItems puts items in a player's free slots at no cost (AI heroes); the ones given. */
export function giveItems(player: Player, def: HeroDefinition, ids: readonly string[]): string[] {
  const inv = inventoryOf(player)
  inv.cooldowns.strict = true
  const keys = keysFor(def)
  const given: string[] = []
  for (const id of ids) {
    const item = itemById(id)
    const slot = keys.findIndex((_, i) => !inv.held[i])
    if (!item || slot < 0 || inv.held.some((h) => h?.id === item.id)) continue
    inv.held[slot] = item
    given.push(item.name)
  }
  return given
}

/** randomItems picks n different items. */
export function randomItems(n: number): string[] {
  return [...items].sort(() => Math.random() - 0.5).slice(0, n).map((i) => i.id)
}

/**
 * aiItems: an AI hero uses its items as a player would. The aim already
 * points at its foe (bots/hero.ts), so targeted items go at it. Rules:
 * Black King Bar under 55% health with a hero near; Blink Dagger to close
 * 500-1200 on a melee hero's foe; Dagon, Scythe and Eul's at a hero within
 * 750; Shiva's with a foe within 700; Refresher once two items are down.
 */
export function aiItems(player: Player, def: HeroDefinition, instance: HeroInstance, ctx: HeroContext, foe: { distance: number; hero: boolean }, health: number, melee: boolean): void {
  const inv = inventories.get(player.slot)
  if (!inv) return
  const keys = keysFor(def)
  const down = inv.held.filter((h) => h && inv.cooldowns.remaining(h.id) > 0).length
  keys.forEach((k, i) => {
    const item = inv.held[i]
    if (!item || inv.cooldowns.remaining(item.id) > 0) return
    const want =
      item.id === 'bkb' ? health < 0.55 && foe.hero && foe.distance < 900
      : item.id === 'blink' ? melee && foe.distance > 500 && foe.distance < 1200
      : item.id === 'dagon' || item.id === 'sheepstick' || item.id === 'euls' ? foe.hero && foe.distance < 750
      : item.id === 'shiva' ? foe.distance < 700
      : item.id === 'refresher' ? down >= 2
      : false
    if (want) itemsInput(player, def, instance, ctx, k.key, () => {})
  })
}

/** forgetItems drops a player's items (they left). */
export function forgetItems(player: Player): void {
  inventories.delete(player.slot)
}
