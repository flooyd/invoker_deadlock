// Invoker: Quas, Wex and Exort orbs; Invoke turns the three held orbs into a
// spell; two slots cast the invoked spells. Played on Seven (hero_gigawatt)
// for movement and hitboxes; his gun is replaced by Invoker's own attack
// (attack.ts), and his abilities are taken over.
//
// Orb passives while held (per orb):
//   Quas  - regenerate health
//   Wex   - move faster (Deadlock's own speed boost while any Wex is held)
//   Exort - attack damage
import {
  Buttons,
  type Child,
  entityPosition,
  giveEntityModifier,
  hideHud,
  holdModifierState,
  type Pawn,
  type Player,
} from 'modlock'

import { play } from '../../core/dotafx'
import { fx, sound, warnOnce } from '../../core/effects'
import { Cooldowns } from '../../core/cooldowns'
import { normalize3, sub } from '../../core/math'
import { launch } from '../../core/projectile'
import { stun } from '../../core/status'
import { abilityGroup, speak } from '../../core/voice'
import { BottomBar, dotaIcon, Gem, Hint, Row, Slot } from '../../hud/hud'
import type { Look } from '../../core/look'
import { hurt } from '../spell'
import type { HeroContext, HeroDefinition, HeroInstance } from '../hero'
import { type InvokerContext, newState } from './context'
import { attackTuning, handPosition, orbLooks } from './attack'
import { DOTA, FX, SOUND } from './fx'
import { combos, Slots, spellById, spellFor } from './invoke'
import { OrbDisplay, type OrbMode, orbStyles } from './orbfx'
import { comboKey, type Orb, orbColors, orbNames, Orbs } from './orbs'
import { alacrityDamageBonus } from './spells/alacrity'
import { coldSnapDamage, coldSnapInterval, coldSnapStun, snapFx } from './spells/cold_snap'

/** keys are the inputs Invoker uses; Deadlock's ability and item binds. */
export const keys = {
  quas: Buttons.ability1,
  wex: Buttons.ability2,
  exort: Buttons.ability3,
  invoke: Buttons.ultimate,
  slot1: Buttons.item1,
  slot2: Buttons.item2,
  attack: Buttons.attack,
}

/**
 * keyNames label the HUD with Deadlock's default binds for the actions the
 * mod reads (Ability 1-4, Item 1-2). A player who rebinds those in
 * Deadlock's settings sees these labels go stale; the mod can't read binds.
 */
export const keyNames = { quas: '1', wex: '2', exort: '3', invoke: '4', slot1: 'Z', slot2: 'X' }

/**
 * stockHud lists the parts of Deadlock's HUD Invoker replaces: Seven's
 * ability bar and upgrades, his gun's ammo, the item slots and stat panel,
 * and the top bar, which holds the Tab scoreboard (Tab switches units,
 * core/control.ts). Health, crosshair and minimap stay.
 */
const stockHud = ['abilities', 'levelUp', 'inventory', 'stats', 'castFailed', 'topBar'] as const

/** orbIcons are Quas, Wex and Exort's Dota icons, drawn in the held-orb gems. */
const orbIcons = { Q: dotaIcon('invoker_quas'), W: dotaIcon('invoker_wex'), E: dotaIcon('invoker_exort') }

const quasRegen = 4 // health per second per Quas
const exortBonus = 0.1 // attack (and gun) damage per Exort
const wexBoost = 'modifier_speed_boost'
const invokeCooldown = 0.35

export const invoker: HeroDefinition = {
  id: 'invoker',
  name: 'Invoker',
  keys: 'Fire: orbs · Quas 1 · Wex 2 · Exort 3 · Invoke 4 · cast Z / X · hold C: look around',
  baseHero: 'hero_gigawatt',
  // The AI casts his combos straight from the list (no orb juggling), paced by each spell's cooldown.
  ai: {
    spells: combos.filter(([combo]) => combo !== 'QQW').map(([combo, s]) => ({ id: s.id, command: `cast ${combo}`, cooldown: s.cooldown, ultimate: combo === 'EEW' })),
    melee: false,
    range: 650,
  },
  buttons: keys.quas | keys.wex | keys.exort | keys.invoke | keys.slot1 | keys.slot2,
  // Fire is watched for everyone but withheld per player (Player.blockInput),
  // so /invoker gun can hand Seven's gun back.
  watch: keys.attack,
  precacheHeroes: [
    'hero_gigawatt',
    'hero_kelvin',
    'hero_haze',
    'hero_inferno',
    'hero_priest',
    'hero_wraith',
    'hero_forge',
    'hero_synth',
    'hero_unicorn',
    'hero_magician',
    'hero_mirage',
  ],
  look: {
    model: 'models/heroes/invoker/invoker_full.vmdl',
    // Dota's Invoker stands ~250 units tall at scale 1; Seven is ~96.
    scale: 0.4,
    yaw: 0,
    idle: 'idle_anim',
    run: 'run_anim',
    death: 'death2',
    runSpeed: 290,
  },
  create(player, look) {
    return new InvokerHero(player, look)
  },
}

class InvokerHero implements HeroInstance {
  private readonly orbs = new Orbs()
  /** orbFx floats the held orbs around the model. */
  private readonly orbFx = new OrbDisplay()
  private readonly slots = new Slots()
  private readonly cooldowns = new Cooldowns()
  private readonly state = newState()
  private nextRegen = 0
  private nextWex = 0
  private message = ''
  private messageUntil = 0
  private seeded = false
  /** orbAttack replaces Seven's gun with Invoker's orbs (/invoker gun toggles). */
  private orbAttack = true
  private firing = false
  private nextAttack = 0
  private rightHand = false
  private orbLook = 0
  /** hudApplied is set once the stock HUD is hidden; a hot reload makes a new instance, which hides it again. */
  private hudApplied = false
  /** disarmed is the pawn held disarmed so Seven's gun can't fire (see applyAttackMode). */
  private disarmed?: number

  constructor(
    readonly player: Player,
    readonly look: Look | undefined,
  ) {}

  spawned(ctx: HeroContext): void {
    // Start like Dota: Quas Wex Exort, nothing invoked yet.
    if (!this.seeded) {
      this.seeded = true
      for (const o of ['Q', 'W', 'E'] as const) this.orbs.add(o)
      this.say('Fire: orbs · 1 Quas · 2 Wex · 3 Exort · 4 Invoke · Z/X cast', ctx.now, 8)
    }
    this.state.ghostUntil = 0
    this.nextWex = 0
    this.firing = false
    this.applyAttackMode()
  }

  input(ctx: HeroContext, pressed: bigint, released: bigint): void {
    if (pressed & keys.attack && this.orbAttack) {
      this.firing = true
      this.attack(ctx)
    }
    if (released & keys.attack) this.firing = false
    if (pressed & keys.quas) this.addOrb(ctx, 'Q')
    if (pressed & keys.wex) this.addOrb(ctx, 'W')
    if (pressed & keys.exort) this.addOrb(ctx, 'E')
    if (pressed & keys.invoke) this.invoke(ctx)
    if (pressed & keys.slot1) this.cast(ctx, 0)
    if (pressed & keys.slot2) this.cast(ctx, 1)
  }

  frame(ctx: HeroContext): void {
    // A new pawn (respawn, hero switch) needs disarming again.
    if (this.orbAttack && ctx.pawn.entity !== this.disarmed) this.hudApplied = false
    if (!this.hudApplied) {
      this.hudApplied = true
      this.applyAttackMode()
    }
    this.orbFx.frame(this.orbs.list, this.orbs.version, this.look, ctx.now, false)
    this.applyWex(ctx.pawn, ctx.now)
    if (this.firing && this.orbAttack) this.attack(ctx)
    // Quas regen, twice a second.
    if (ctx.now >= this.nextRegen) {
      this.nextRegen = ctx.now + 0.5
      const q = this.orbs.count('Q')
      if (q > 0 && ctx.pawn.health < ctx.pawn.maxHealth) this.player.heal(quasRegen * q * 0.5)
    }
    // Ghost Walk fades the model.
    if (this.look) this.look.setAlpha(ctx.now < this.state.ghostUntil ? 70 : 255)
    // Cold Snap debuffs that ran out.
    for (const [entity, snap] of this.state.coldSnapped) {
      if (ctx.now >= snap.until) {
        snap.debuff?.remove()
        this.state.coldSnapped.delete(entity)
      }
    }
  }

  downed(now: number): void {
    this.orbFx.frame(this.orbs.list, this.orbs.version, this.look, now, true)
  }

  outgoing(hit: { amount: number }, ctx: HeroContext): number | undefined {
    // Shooting breaks Ghost Walk.
    if (ctx.now < this.state.ghostUntil) this.endGhostWalk(ctx)
    let mult = 1 + exortBonus * this.orbs.count('E')
    if (ctx.now < this.state.alacrityUntil) mult += alacrityDamageBonus
    return mult === 1 ? undefined : hit.amount * mult
  }

  damaged(hit: { victim: number; dealt: number }, now: number): void {
    const snap = this.state.coldSnapped.get(hit.victim)
    if (!snap || now >= snap.until || now < snap.nextProc || hit.dealt <= 0) return
    snap.nextProc = now + coldSnapInterval
    stun(hit.victim, coldSnapStun)
    hurt(this.player, hit.victim, coldSnapDamage, 'Cold Snap proc')
    const at = entityPosition(hit.victim)?.position
    const from = this.player.pawn()?.position
    if (at) {
      if (DOTA.coldSnap && from) snapFx(hit.victim, at, from)
      else fx(FX.coldProc, { ...at, z: at.z + 50 }, 1.2)
    }
    sound(hit.victim, SOUND.coldProc)
  }

  hud(_player: Player, pawn: Pawn | undefined, now: number): Child {
    const held = this.orbs.list
    const gems = [0, 1, 2].map((i) => {
      const o = held[i]
      return o ? (
        <Gem letter={o} color={orbColors[o]} keyName={orbNames[o]} lit={true} icon={orbIcons[o]} />
      ) : (
        <Gem letter="·" color="#ffffff" keyName="" lit={false} />
      )
    })
    const ready = spellFor(this.orbs.key)
    const slot = (i: 0 | 1, keyName: string) => {
      const s = this.slots.get(i)
      return s ? (
        <Slot keyName={keyName} name={s.name} color={s.color} cooldown={this.cooldowns.remaining(s.id)} subtitle={comboOf(s.id)} icon={s.icon} />
      ) : (
        <Slot keyName={keyName} name="" color="#ffffff" cooldown={0} empty={true} />
      )
    }
    const hint =
      now < this.messageUntil
        ? this.message
        : ready
          ? `${keyNames.invoke}: Invoke ${ready.name}`
          : ''
    return (
      <BottomBar>
        <Hint text={hint} color={now < this.messageUntil ? '#ffe9a8' : undefined} />
        <Row>
          {slot(0, keyNames.slot1)}
          <Row>{gems}</Row>
          {slot(1, keyNames.slot2)}
        </Row>
        {pawn && pawn.health <= 0 ? <Hint text="Respawning..." /> : null}
      </BottomBar>
    )
  }

  command(ctx: HeroContext, args: string): string | undefined {
    const [verb, ...rest] = args.trim().split(/\s+/)
    switch (verb) {
      case 'refresh':
        this.cooldowns.reset()
        return 'Cooldowns reset'
      case 'give': {
        const spell = spellFor(comboKey(rest[0] ?? '')) ?? spellById(rest[0] ?? '')
        if (!spell) return 'Usage: /invoker give EEE (or a spell id)'
        this.slots.invoke(spell)
        return `${spell.name} invoked`
      }
      case 'cast': {
        const spell = spellFor(comboKey(rest[0] ?? '')) ?? spellById(rest[0] ?? '')
        if (!spell) return 'Usage: /invoker cast EEE'
        this.slots.invoke(spell)
        this.cast(ctx, 0, true)
        return undefined
      }
      case 'gun':
        this.orbAttack = !this.orbAttack
        this.firing = false
        this.applyAttackMode()
        return this.orbAttack ? 'Invoker orbs on the fire button' : 'Seven gun on the fire button'
      case 'orb':
        this.orbLook = (this.orbLook + 1) % orbLooks.length
        return `Orb look ${this.orbLook + 1}/${orbLooks.length}: ${orbLooks[this.orbLook].name}`
      case 'attack':
        this.nextAttack = 0
        this.attack(ctx)
        return undefined
      case 'orbs':
        return this.orbsCommand(rest[0], ctx.now)
      default:
        return 'Usage: /invoker refresh | give <combo> | cast <combo> | gun | orb | orbs [q|w|e|attach|orbit|off]'
    }
  }

  dispose(): void {
    this.player.blockInput(0n)
    this.disarm(undefined)
    this.orbFx.clear()
    for (const snap of this.state.coldSnapped.values()) snap.debuff?.remove()
    this.state.coldSnapped.clear()
  }

  /**
   * orbsCommand handles /invoker orbs: no argument reports the mode and what
   * the pinned orbs measured; q, w or e cycles that orb's look; attach,
   * orbit or off switches how they float.
   */
  private orbsCommand(arg: string | undefined, now: number): string {
    const which = arg?.toUpperCase()
    if (which === 'Q' || which === 'W' || which === 'E') {
      const style = this.orbFx.cycleStyle(which, now)
      return `${orbNames[which]} orb: ${style.name} (${this.orbFx.style[which] + 1}/${orbStyles[which].length})`
    }
    if (arg === 'attach' || arg === 'orbit' || arg === 'off') {
      this.orbFx.setMode(arg as OrbMode, now)
      return `Floating orbs: ${arg}`
    }
    const looks = (['Q', 'W', 'E'] as const).map((o) => `${orbNames[o]} ${this.orbFx.styleOf(o).name}`).join(', ')
    return `Floating orbs: ${this.orbFx.mode} (${looks}). Measured: ${this.orbFx.report}`
  }

  private addOrb(ctx: HeroContext, orb: Orb): void {
    this.orbs.add(orb)
    this.nextWex = 0
    this.applyWex(ctx.pawn, ctx.now)
  }

  /**
   * applyWex refreshes Deadlock's speed boost on the hero while Wex is held.
   * player.holdModifier refuses standalone modifiers ("the hero has no
   * ability to apply the modifier"); giveEntityModifier takes them, so it is
   * given for a second and topped up twice a second.
   */
  private applyWex(pawn: Pawn, now: number): void {
    if (this.orbs.count('W') === 0 || now < this.nextWex) return
    this.nextWex = now + 0.5
    if (!giveEntityModifier(pawn.entity, wexBoost, 1)) warnOnce(`${wexBoost} refused; Wex gives no speed`)
  }

  private invoke(ctx: HeroContext): void {
    if (!this.cooldowns.ready('invoke')) return
    const key = this.orbs.key
    const spell = spellFor(key)
    if (!spell) {
      this.say('Hold three orbs to Invoke', ctx.now)
      return
    }
    this.cooldowns.start('invoke', invokeCooldown)
    if (this.slots.invoke(spell)) {
      if (DOTA.invoke) play(DOTA.invoke, ctx.pawn.position, { parent: ctx.pawn.entity, seconds: 2 })
      else fx(FX.invoke, ctx.pawn.position, 1.5, { parent: ctx.pawn.entity })
      sound(ctx.pawn.entity, SOUND.invoke)
      speak(ctx.pawn.entity, 'invoker', 'ability_invoke', 0.3)
      this.look?.play('cast', 0.5, ctx.now)
    }
  }

  private cast(ctx: HeroContext, index: 0 | 1, free = false): void {
    const spell = this.slots.get(index)
    if (!spell) {
      this.say('Nothing invoked: pick 3 orbs, then Invoke', ctx.now)
      return
    }
    const left = this.cooldowns.remaining(spell.id)
    if (left > 0 && !free) {
      this.say(`${spell.name}: ${left.toFixed(1)}s`, ctx.now, 1)
      return
    }
    if (spell.id !== 'ghost_walk' && ctx.now < this.state.ghostUntil) this.endGhostWalk(ctx)
    const ictx: InvokerContext = {
      ...ctx,
      team: ctx.pawn.team,
      state: this.state,
      playAnim: (seq, seconds) => this.look?.play(seq, seconds, ctx.now),
      endGhostWalk: () => this.endGhostWalk(ctx),
    }
    const result = spell.cast(ictx)
    if (result !== true) {
      this.say(result, ctx.now, 1.5)
      return
    }
    if (!free) this.cooldowns.start(spell.id, spell.cooldown)
    if (spell.anim) this.look?.play(spell.anim, spell.animSeconds ?? 0.6, ctx.now)
    // He names the spell as he casts it ("Sun strike!", "Exort Trionis!").
    speak(ctx.pawn.entity, 'invoker', abilityGroup('invoker', spell.id), 0.65)
  }

  refreshHud(): void {
    this.hudApplied = false
  }

  /** applyAttackMode hides the stock HUD Invoker replaces and withholds Seven's gun while the orbs replace it. */
  private applyAttackMode(): void {
    this.player.blockInput(this.orbAttack ? keys.attack : 0n)
    hideHud(this.player, this.orbAttack ? [...stockHud, 'ammo'] : [...stockHud])
    // Blocking the button stops the server's shot, but on a click the client
    // still predicts Seven's gun from its own buttons and draws his bullet and
    // its sound. Disarmed (a networked state), Seven can't fire at all; the
    // orbs are mod code and don't care.
    this.disarm(this.orbAttack ? this.player.pawn()?.entity : undefined)
  }

  /** disarm holds pawn disarmed and lets go of the pawn held before (undefined: none). */
  private disarm(pawn: number | undefined): void {
    if (pawn === this.disarmed) return
    if (this.disarmed !== undefined) holdModifierState(this.disarmed, 'MODIFIER_STATE_DISARMED', false)
    if (pawn !== undefined) holdModifierState(pawn, 'MODIFIER_STATE_DISARMED', true)
    this.disarmed = pawn
  }

  /** attack throws one orb at the crosshair when the attack timer allows. */
  private attack(ctx: HeroContext): void {
    if (ctx.now < this.nextAttack) return
    const alacrity = ctx.now < this.state.alacrityUntil
    const interval = alacrity ? attackTuning.alacrityInterval : attackTuning.interval
    this.nextAttack = ctx.now + interval
    if (ctx.now < this.state.ghostUntil) this.endGhostWalk(ctx)

    const pawn = ctx.pawn
    this.rightHand = !this.rightHand
    const from = handPosition(pawn.position, pawn.eyeAngles.yaw, this.rightHand)
    const a = ctx.aim(attackTuning.range)
    // Fly from the hand to what the crosshair sees; up close, along the camera ray.
    const toPoint = sub(a.point, from)
    const dir = Math.hypot(toPoint.x, toPoint.y, toPoint.z) > 120 ? normalize3(toPoint) : a.dir
    const look = orbLooks[this.orbLook]
    const exort = this.orbs.count('E')
    const amount = attackTuning.damage * (1 + exortBonus * exort + (alacrity ? alacrityDamageBonus : 0))
    const model = this.look?.modelEntity
    const player = this.player

    launch({
      team: pawn.team,
      from,
      dir,
      speed: attackTuning.speed,
      range: attackTuning.range,
      radius: attackTuning.radius,
      fx: look.fly,
      // Dota's orb steers itself and its impact is its own end cap.
      ...(look.steer ? { steer: {} } : { impactFx: look.impact }),
      impactSound: attackTuning.hitSound,
      ignore: model !== undefined ? [pawn.entity, model] : [pawn.entity],
      onHit: (target) => {
        if (target) hurt(player, target.entity, amount, 'Orb attack')
      },
    })
    sound(pawn.entity, attackTuning.castSound)
    const anim = attackTuning.anims[this.rightHand ? 0 : 1]
    this.look?.play(anim, Math.min(interval, 0.4), ctx.now, 0.45 / interval)
  }

  private endGhostWalk(ctx: HeroContext): void {
    this.state.ghostUntil = 0
    holdModifierState(ctx.pawn.entity, 'MODIFIER_STATE_INVISIBLE_TO_ENEMY', false)
  }

  private say(text: string, now: number, seconds = 2): void {
    this.message = text
    this.messageUntil = now + seconds
  }
}

/** comboOf shows a spell's orbs, e.g. "E E E", for its slot. */
function comboOf(id: string): string {
  const found = combos.find(([, s]) => s.id === id)
  return found ? [...found[0]].join(' ') : ''
}
