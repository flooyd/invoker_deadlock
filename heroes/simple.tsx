// simpleHero: a hero made of data. Most Dota heroes are four abilities on
// four keys, an attack and a model, so a new hero is one call:
//
//   export const puck = simpleHero({
//     id: 'puck', name: 'Puck', baseHero: 'hero_gigawatt',
//     model: 'puck',                       // core/models.gen.ts catalogue name
//     spells: [illusoryOrb, waningRift, phaseShift, dreamCoil],
//   })                                     // attack: dotaAttack('puck') by default
//
// Spells go on Ability 1-4 (keys 1 2 3 4) in order, a fifth on Item 4 (V), each with its cooldown,
// cast animation and HUD slot; the fire button is the hero's Dota attack
// (core/attack.ts). Spells get ctx.hero (HeroRuntime) for what real abilities
// need: state that lasts between casts, channels, toggles, recasts, passives
// that change the attack or incoming damage, and swapping the model. For a
// hero whose keys don't map one-to-one to spells (Invoker), write a
// HeroInstance by hand instead.
import { Buttons, type Child, type DamageEvent, hideHud, holdModifierState, type Pawn, type Player } from 'modlock'

import { AutoAttack, dotaAttack, type AttackSpec, type ShotExtra } from '../core/attack'
import { Cooldowns } from '../core/cooldowns'
import type { Look, LookOptions } from '../core/look'
import { declare } from '../core/effects'
import { dotaModels, dotaScale, type DotaModelName } from '../core/models.gen'
import type { Target } from '../core/targeting'
import { abilityGroup, speak } from '../core/voice'
import { BottomBar, Hint, Row, Slot } from '../hud/hud'
import type { HeroContext, HeroDefinition, HeroInstance } from './hero'
import type { Spell, SpellContext } from './spell'

/**
 * abilityKeys are Deadlock's Ability 1-4 binds, then Item 4 (V) for a fifth
 * spell (Earth Spirit's Stone Remnant), and the labels for their default
 * keys. Item 1-3 stay free: Invoker's orbs and the camera key use them.
 */
const abilityKeys = [Buttons.ability1, Buttons.ability2, Buttons.ability3, Buttons.ultimate, Buttons.item4] as const
const abilityKeyNames = ['1', '2', '3', '4', 'V'] as const

/**
 * stockHud is the part of Deadlock's HUD a simple hero replaces: the stock
 * ability bar (and ammo, with an attack), and the top bar, which holds the
 * Tab scoreboard: Tab switches units instead (core/control.ts).
 */
const stockHud = ['abilities', 'levelUp', 'castFailed', 'topBar'] as const

/** Channel is an ability the hero holds still for (Freezing Field, Dismember, Teleportation). */
export interface Channel {
  /** id is the spell's; casting another spell or dying breaks the channel. */
  readonly id: string
  readonly seconds: number
  /** anim loops on the model while channelling. */
  readonly anim?: string
  /** still holds the hero in place (Dota channels root); default true. */
  readonly still?: boolean
  /** tick runs every frame with seconds since the start. */
  tick?(ctx: SimpleSpellContext, elapsed: number): void
  /** end runs once: completed is false when the channel was broken. */
  end?(ctx: SimpleSpellContext | undefined, completed: boolean): void
}

/** HeroRuntime is what a simple hero's spells can do to their hero. */
export interface HeroRuntime {
  readonly player: Player
  readonly look: Look | undefined
  /** state is per-player state that lasts between casts, made by init the first time. */
  state<T>(key: string, init: () => T): T
  startCooldown(id: string, seconds: number): void
  cooldownLeft(id: string): number
  /** note shows short text under a spell's HUD slot (ON, a timer); undefined clears it. */
  note(id: string, text: string | undefined): void
  say(text: string, seconds?: number): void
  channel(c: Channel): void
  stopChannel(completed?: boolean): void
  readonly channeling: string | undefined
  /** holdAttack stops the auto attack until then (Phase Shift, a channel). */
  holdAttack(until: number): void
  /** swapModel draws the hero as another model (Primal Split); undefined restores its own. */
  swapModel(options: LookOptions | undefined, now: number): void
  /** attack is the hero's auto attack, if it has one. */
  readonly attack: AttackSpec | undefined
  /** setAttackAnims swaps the attack's animations (a swapped model); undefined restores them. */
  setAttackAnims(anims: readonly string[] | undefined): void
  /** setAttackSpeed multiplies the attack rate (1 is normal). */
  setAttackSpeed(speed: number): void
}

/** SimpleSpellContext is a SpellContext with the hero runtime. */
export interface SimpleSpellContext extends SpellContext {
  readonly hero: HeroRuntime
}

/** SimpleSpell is a spell of a simple hero, with optional hooks beyond its cast. */
export interface SimpleSpell extends Spell<SimpleSpellContext> {
  /** passive spells don't cast: their hooks work all the time and the key does nothing. */
  readonly passive?: boolean
  /** manualCooldown: the spell starts its own cooldown (recasts such as Illusory Orb's jaunt). */
  readonly manualCooldown?: boolean
  /** cooldownScale multiplies every cooldown the hero starts (Arcane Aura: 0.75). */
  readonly cooldownScale?: number
  /** recast: when it returns true, the key casts even on cooldown (the jaunt to a flying orb). */
  recast?(ctx: SimpleSpellContext): boolean
  /** frame runs every frame while the hero lives. */
  frame?(ctx: SimpleSpellContext): void
  /** spawned runs when the hero (re)spawns. */
  spawned?(ctx: SimpleSpellContext): void
  /** modifyAttack changes the auto attack's damage on a target (crits, bonuses). */
  modifyAttack?(amount: number, target: Target, ctx: SimpleSpellContext): number
  /** attackHit runs after each auto attack hit. */
  attackHit?(target: Target, ctx: SimpleSpellContext): void
  /** attackShot runs as a ranged attack is thrown and may change that throw (Chilling Touch); the first spell to answer wins. */
  attackShot?(ctx: SimpleSpellContext): ShotExtra | undefined
  /** afterCast runs on every spell of the hero after any of them casts (Shadow Walk ends when another spell is cast). */
  afterCast?(spellId: string, ctx: SimpleSpellContext): void
  /** incoming changes damage the hero takes (shields, invulnerability). */
  incoming?(amount: number, hit: DamageEvent, ctx: SimpleSpellContext): number
  /** died runs when the hero dies: end what follows it. */
  died?(hero: HeroRuntime, now: number): void
  /** dispose cleans up when the player changes hero or leaves. */
  dispose?(hero: HeroRuntime): void
}

export interface SimpleHeroOptions {
  readonly id: string
  readonly name: string
  /** baseHero is the stock hero played underneath (movement, gun, hitboxes). */
  readonly baseHero: string
  /** model is a catalogue name (core/models.gen.ts) or full LookOptions; omit to keep the stock model. */
  readonly model?: DotaModelName | LookOptions
  /** spells go on Ability 1-4, in order, and a fifth on Item 4 (V) (at most five). */
  readonly spells: readonly SimpleSpell[]
  /**
   * attack replaces the stock gun on the fire button. Default: dotaAttack(model)
   * when the model is a catalogue name with Dota attack data; null keeps the gun.
   */
  readonly attack?: AttackSpec | null
  /** precacheHeroes are stock heroes whose particles and sounds the spells borrow. */
  readonly precacheHeroes?: readonly string[]
  /** greeting is shown when the hero first spawns. */
  readonly greeting?: string
  /** extra adds behaviour on top: a passive each frame, gun changes, a debug command. */
  readonly extra?: {
    frame?(ctx: HeroContext): void
    outgoing?: HeroInstance['outgoing']
    damaged?: HeroInstance['damaged']
    command?(ctx: HeroContext, args: string): string | undefined
    dispose?(): void
  }
}

/** dotaLook is LookOptions for a catalogue model, with its guessed idle/run/death sequences. */
export function dotaLook(name: DotaModelName, overrides: Partial<LookOptions> = {}): LookOptions {
  const m = dotaModels[name] as { resource: string; idle?: string; run?: string; death?: string }
  return {
    // Declared for precache: call dotaLook at module load (not in a cast), or
    // the model isn't resident and swapping to it fails.
    model: declare(m.resource),
    scale: dotaScale,
    yaw: 0,
    idle: m.idle ?? 'idle',
    run: m.run ?? m.idle ?? 'idle',
    death: m.death,
    // Dota heroes run at ~300 units/s at scale 1; look.ts scales playback by the real speed.
    runSpeed: 290,
    ...overrides,
  }
}

export function simpleHero(o: SimpleHeroOptions): HeroDefinition {
  if (o.spells.length > abilityKeys.length) throw new Error(`${o.id}: at most ${abilityKeys.length} spells`)
  const keys = abilityKeys.slice(0, o.spells.length)
  const attack = o.attack === null ? undefined : (o.attack ?? (typeof o.model === 'string' ? dotaAttack(o.model) : undefined))
  const spellKeys = o.spells.map((s, i) => `${abilityKeyNames[i]} ${s.name}`).join(' · ')
  return {
    id: o.id,
    name: o.name,
    keys: `${attack ? 'Fire: attack · ' : ''}${spellKeys} · hold C: look around`,
    baseHero: o.baseHero,
    buttons: keys.reduce((bits, k) => bits | k, 0n),
    watch: Buttons.attack,
    precacheHeroes: o.precacheHeroes ?? [o.baseHero],
    look: o.model === undefined ? undefined : typeof o.model === 'string' ? dotaLook(o.model) : o.model,
    create: (player, look) => new SimpleHero(o, keys, attack, player, look),
    ai: {
      spells: o.spells.flatMap((s, i) => (s.passive ? [] : [{ id: s.id, press: keys[i], cooldown: s.cooldown, ultimate: keys[i] === Buttons.ultimate }])),
      melee: attack?.melee ?? false,
      range: attack?.range ?? 700,
    },
  }
}

class SimpleHero implements HeroInstance, HeroRuntime {
  private readonly cooldowns = new Cooldowns()
  private readonly states = new Map<string, unknown>()
  private readonly notes = new Map<string, string>()
  private message = ''
  private messageUntil = 0
  private greeted = false
  private hudApplied = false
  /** disarmed is the pawn held disarmed so the stock gun can't fire (see applyHud). */
  private disarmed?: number
  private now = 0
  private ctx?: HeroContext
  private current?: { c: Channel; start: number }
  private stillHeld?: number
  private attackHeldUntil = 0
  private ownLook?: LookOptions
  /** dead is set from the first downed frame until the next spawn. */
  private dead = false
  private readonly auto?: AutoAttack
  readonly attack: AttackSpec | undefined
  readonly outgoing?: HeroInstance['outgoing']
  readonly damaged?: HeroInstance['damaged']

  constructor(
    private readonly o: SimpleHeroOptions,
    private readonly keys: readonly bigint[],
    attack: AttackSpec | undefined,
    readonly player: Player,
    readonly look: Look | undefined,
  ) {
    this.outgoing = o.extra?.outgoing
    this.damaged = o.extra?.damaged
    if (attack) {
      // Spells' passives see each hit (crits, on-hit effects).
      this.attack = {
        ...attack,
        modify: (amount, target, ctx) => {
          let out = attack.modify ? attack.modify(amount, target, ctx) : amount
          const sctx = this.spellCtx(ctx)
          for (const s of this.o.spells) if (s.modifyAttack) out = s.modifyAttack(out, target, sctx)
          return out
        },
        onHit: (target, ctx) => {
          attack.onHit?.(target, ctx)
          const sctx = this.spellCtx(ctx)
          for (const s of this.o.spells) s.attackHit?.(target, sctx)
        },
        shot: (ctx) => {
          const sctx = this.spellCtx(ctx)
          for (const s of this.o.spells) {
            const extra = s.attackShot?.(sctx)
            if (extra) return extra
          }
          return attack.shot?.(ctx)
        },
      }
      this.auto = new AutoAttack(this.attack, player, look)
    }
  }

  // HeroRuntime ------------------------------------------------------------

  state<T>(key: string, init: () => T): T {
    if (!this.states.has(key)) this.states.set(key, init())
    return this.states.get(key) as T
  }

  startCooldown(id: string, seconds: number): void {
    this.cooldowns.start(id, seconds * this.cooldownScale())
  }

  /** cooldownScale is the product of the spells' cooldownScale (passives such as Arcane Aura). */
  private cooldownScale(): number {
    let k = 1
    for (const s of this.o.spells) k *= s.cooldownScale ?? 1
    return k
  }

  cooldownLeft(id: string): number {
    return this.cooldowns.remaining(id)
  }

  note(id: string, text: string | undefined): void {
    if (text === undefined) this.notes.delete(id)
    else this.notes.set(id, text)
  }

  say(text: string, seconds = 2.5): void {
    this.message = text
    this.messageUntil = this.now + seconds
  }

  get channeling(): string | undefined {
    return this.current?.c.id
  }

  channel(c: Channel): void {
    this.stopChannel(false)
    this.current = { c, start: this.now }
    const pawn = this.player.pawn()
    if (pawn && c.still !== false) {
      holdModifierState(pawn.entity, 'MODIFIER_STATE_MOVEMENT_INPUT_DISABLED', true)
      this.stillHeld = pawn.entity
    }
    // hold, not play: play runs a sequence once, so a channel longer than one
    // cycle dropped back to idle/run partway through.
    if (c.anim) this.look?.hold(c.anim, c.seconds, this.now)
    this.holdAttack(this.now + c.seconds)
  }

  stopChannel(completed = false): void {
    const cur = this.current
    if (!cur) return
    this.current = undefined
    if (this.stillHeld !== undefined) {
      holdModifierState(this.stillHeld, 'MODIFIER_STATE_MOVEMENT_INPUT_DISABLED', false)
      this.stillHeld = undefined
    }
    this.attackHeldUntil = 0
    if (!completed) this.look?.play(this.look.options.idle, 0.05, this.now, 1)
    cur.c.end?.(this.ctx ? this.spellCtx(this.ctx) : undefined, completed)
  }

  setAttackSpeed(speed: number): void {
    if (this.auto) this.auto.speed = speed
  }

  setAttackAnims(anims: readonly string[] | undefined): void {
    if (this.auto) this.auto.anims = anims
  }

  holdAttack(until: number): void {
    this.attackHeldUntil = Math.max(this.attackHeldUntil, until)
  }

  swapModel(options: LookOptions | undefined, now: number): void {
    const look = this.look
    if (!look) return
    if (options && !this.ownLook) this.ownLook = look.options
    const next = options ?? this.ownLook
    if (!next || next === look.options) return
    if (!options) this.ownLook = undefined
    look.options = next
    const pawn = this.player.pawn()
    if (pawn) look.attach(pawn, now)
  }

  // HeroInstance -----------------------------------------------------------

  spawned(ctx: HeroContext): void {
    this.dead = false
    this.now = ctx.now
    this.ctx = ctx
    this.applyHud()
    if (!this.greeted) {
      this.greeted = true
      const keysLine = this.o.spells.map((s, i) => `${abilityKeyNames[i]} ${s.name}`).join(' · ')
      this.say(this.o.greeting ?? keysLine, 8)
    }
    const sctx = this.spellCtx(ctx)
    for (const s of this.o.spells) s.spawned?.(sctx)
  }

  input(ctx: HeroContext, pressed: bigint, released: bigint): void {
    this.now = ctx.now
    this.ctx = ctx
    if (this.auto) {
      if (pressed & Buttons.attack) this.auto.press(ctx)
      if (released & Buttons.attack) this.auto.release()
    }
    this.keys.forEach((key, i) => {
      if (pressed & key) this.cast(ctx, this.o.spells[i])
    })
  }

  frame(ctx: HeroContext): void {
    this.now = ctx.now
    this.ctx = ctx
    // A new pawn (respawn, hero switch) needs disarming again.
    if (this.auto && ctx.pawn.entity !== this.disarmed) this.hudApplied = false
    if (!this.hudApplied) {
      // A hot reload makes a new instance; hide the stock bar again.
      this.hudApplied = true
      this.applyHud()
    }
    const sctx = this.spellCtx(ctx)
    const cur = this.current
    if (cur) {
      const elapsed = ctx.now - cur.start
      cur.c.tick?.(sctx, elapsed)
      if (this.current === cur && elapsed >= cur.c.seconds) this.stopChannel(true)
    }
    this.auto?.frame(ctx, ctx.now < this.attackHeldUntil)
    for (const s of this.o.spells) s.frame?.(sctx)
    this.o.extra?.frame?.(ctx)
  }

  downed(now: number): void {
    this.now = now
    if (this.dead) return
    this.dead = true
    if (this.current) this.stopChannel(false)
    this.auto?.release()
    for (const s of this.o.spells) s.died?.(this, now)
  }

  incoming(hit: DamageEvent, ctx: HeroContext): number | undefined {
    let amount = hit.amount
    const sctx = this.spellCtx(ctx)
    for (const s of this.o.spells) if (s.incoming) amount = s.incoming(amount, hit, sctx)
    return amount === hit.amount ? undefined : amount
  }

  hud(_player: Player, pawn: Pawn | undefined, now: number): Child {
    return (
      <BottomBar>
        <Hint text={now < this.messageUntil ? this.message : ''} color="#ffe9a8" />
        <Row>
          {this.o.spells.map((s, i) => (
            <Slot
              keyName={abilityKeyNames[i]}
              name={s.name}
              color={s.color}
              cooldown={this.cooldowns.remaining(s.id)}
              icon={s.icon}
              subtitle={this.notes.get(s.id) ?? (s.passive ? 'passive' : undefined)}
            />
          ))}
        </Row>
        {pawn && pawn.health <= 0 ? <Hint text="Respawning..." /> : null}
      </BottomBar>
    )
  }

  command(ctx: HeroContext, args: string): string | undefined {
    const [verb, ...rest] = args.trim().split(/\s+/)
    if (verb === 'refresh') {
      this.cooldowns.reset()
      return 'Cooldowns reset'
    }
    if (verb === 'cast') {
      const spell = this.o.spells.find((s) => s.id === rest[0] || String(this.o.spells.indexOf(s) + 1) === rest[0])
      if (!spell) return `Usage: /${this.o.id} cast <1-${this.o.spells.length} or ${this.o.spells.map((s) => s.id).join('|')}>`
      this.cast(ctx, spell, true)
      return undefined
    }
    if (verb === 'attack') {
      // One attack now (the self-test's fire button).
      if (!this.auto) return 'This hero uses the stock gun'
      this.auto.press(ctx)
      this.auto.release()
      return undefined
    }
    return this.o.extra?.command?.(ctx, args) ?? `Usage: /${this.o.id} refresh | cast <spell> | attack`
  }

  dispose(): void {
    this.stopChannel(false)
    for (const s of this.o.spells) s.dispose?.(this)
    this.auto?.dispose()
    this.player.blockInput(0n)
    if (this.disarmed !== undefined) holdModifierState(this.disarmed, 'MODIFIER_STATE_DISARMED', false)
    this.disarmed = undefined
    this.o.extra?.dispose?.()
  }

  // ------------------------------------------------------------------------

  refreshHud(): void {
    this.hudApplied = false
  }

  /** applyHud hides the stock HUD this hero replaces, and withholds the gun when it has its own attack. */
  private applyHud(): void {
    this.player.blockInput(this.auto ? Buttons.attack : 0n)
    hideHud(this.player, this.auto ? [...stockHud, 'ammo'] : [...stockHud])
    // Blocking the button stops the server's shot, but the client predicts the
    // stock gun from its own buttons and still draws a bullet. Disarmed, the
    // stock hero can't fire at all; the hero's own attack is mod code and
    // doesn't care.
    const pawn = this.player.pawn()
    if (this.auto && pawn && pawn.entity !== this.disarmed) {
      if (this.disarmed !== undefined) holdModifierState(this.disarmed, 'MODIFIER_STATE_DISARMED', false)
      holdModifierState(pawn.entity, 'MODIFIER_STATE_DISARMED', true)
      this.disarmed = pawn.entity
    }
  }

  private spellCtx(ctx: HeroContext): SimpleSpellContext {
    return {
      ...ctx,
      team: ctx.pawn.team,
      playAnim: (seq, seconds) => this.look?.play(seq, seconds, ctx.now),
      hero: this,
    }
  }

  private cast(ctx: HeroContext, spell: SimpleSpell, free = false): void {
    if (spell.passive) {
      this.say(`${spell.name} is passive`, 1)
      return
    }
    const sctx = this.spellCtx(ctx)
    const left = this.cooldowns.remaining(spell.id)
    if (left > 0 && !free && !spell.recast?.(sctx)) {
      this.say(`${spell.name}: ${left.toFixed(1)}s`, 1)
      return
    }
    // Casting breaks a channel (another key), as in Dota.
    if (this.current && this.current.c.id !== spell.id) this.stopChannel(false)
    const result = spell.cast(sctx)
    if (result !== true) {
      this.say(result, 1.5)
      return
    }
    if (!free && !spell.manualCooldown) this.startCooldown(spell.id, spell.cooldown)
    for (const s of this.o.spells) s.afterCast?.(spell.id, sctx)
    // The hero calls out the ability, as in Dota (its own voice lines, when built).
    speak(ctx.pawn.entity, this.o.id, abilityGroup(this.o.id, spell.id), 0.5)
    if (spell.anim && this.current?.c.id !== spell.id) this.look?.play(spell.anim, spell.animSeconds ?? 0.6, ctx.now)
  }
}

/** SpellOf narrows a scaffolded Spell to a SimpleSpell (they're compatible). */
export type { Spell }
