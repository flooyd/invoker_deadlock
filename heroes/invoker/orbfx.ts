// Invoker's held orbs, floating around him as in Dota.
//
// Each orb is pinned to one of the model's orb points (attach_orb1-3). Dota's
// animations swing those points around his head, so pinned orbs follow every
// animation the way Dota's do. A new orb replaces the oldest one in its place,
// so only one orb changes per key press.
//
// The first look of each orb is Dota's own particle (invoker_quas_orb, _wex_,
// _exort_). It flies from control point 0 to control point 1 and stays there,
// as in Dota, where point 1 is the orb's attachment: here an invisible marker
// is pinned to the attachment and point 1 follows it. The other looks are
// Deadlock particles pinned to the point directly (/invoker orbs q|w|e cycles).
//
// The server never animates the model, only the game client does, so the
// server sees each pin hold still at the orb's resting point (about head
// height, behind him); the client moves it with the animation. A pin that
// fails sits on his feet instead, and then the orbs circle him in script.
// /invoker orbs reports which mode is running and where the pins landed.
import { entityPosition, fireInput, log, type Vector, type WorldObject } from 'modlock'

import { declare, fx, marker, warnOnce } from '../../core/effects'
import { rotateFlat } from '../../core/math'
import type { Look } from '../../core/look'
import { DOTA } from './fx'
import type { Orb } from './orbs'

/** OrbStyle is one look an orb can take: particles layered at its point. */
export interface OrbStyle {
  name: string
  layers: string[]
  /** dota: a Dota orb particle, which flies to control point 1 (see the top of the file). */
  dota?: boolean
}

/** dotaStyle is an orb's Dota look, if its particle compiled. */
function dotaStyle(name: string, particle: string | undefined): OrbStyle[] {
  return particle ? [{ name, layers: [particle], dota: true }] : []
}

/** flyFrom is how far above his feet a Dota orb appears before it flies to its point. */
const flyFrom = 130

const flame = declare('particles/abilities/inferno/inferno_flame_dash_fire_stylized.vpcf')

/**
 * orbStyles are the looks each orb cycles through (/invoker orbs q|w|e).
 * Deadlock particles have no colour control, so each is a stock effect that
 * already has the colour: none of them reads a control point beyond 0
 * (checked with `modlock kv3`), so they work pinned to a point.
 */
export const orbStyles: Record<Orb, OrbStyle[]> = {
  Q: [
    ...dotaStyle("Dota's Quas", DOTA.quasOrb),
    { name: 'blue flare', layers: [declare('particles/abilities/chrono/chrono_sphere_projectile_glow.vpcf')] },
    { name: 'cyan wisp', layers: [declare('particles/abilities/familiar/familiar_helpinghand_projectile_glow.vpcf')] },
    { name: 'blue glow', layers: [declare('particles/abilities/chrono/chrono_swap_projectile_glow.vpcf')] },
  ],
  W: [
    ...dotaStyle("Dota's Wex", DOTA.wexOrb),
    { name: 'violet glow', layers: [declare('particles/abilities/nano/nano_flash_bomb_projectile_glow.vpcf')] },
    { name: 'violet haze', layers: [declare('particles/abilities/unicorn/unicorn_lighteater_projectile_glow.vpcf')] },
  ],
  E: [
    ...dotaStyle("Dota's Exort", DOTA.exortOrb),
    { name: 'flame', layers: [flame] },
    { name: 'flame and embers', layers: [flame, declare('particles/abilities/inferno/inferno_flame_dash_ember.vpcf')] },
    { name: 'orange glow', layers: [declare('particles/abilities/archer/archer_immobilize_trap_projectile_glow.vpcf')] },
  ],
}

/** attachments are the model's orb points, one per slot. */
const attachments = ['attach_orb1', 'attach_orb2', 'attach_orb3'] as const

/** orbit shapes the script fallback: a ring around his head. Invoker stands ~100 units at scale 0.4. */
const orbit = { radius: 30, height: 88, speed: 1.8, bob: 5 }

/**
 * probe times the check of where pinned orbs landed, after each rebuild of
 * all three. A pin takes effect on the frame after it is set, so the first
 * moments read the model's origin and are skipped.
 */
const probe = { wait: 0.3, seconds: 1 }

export type OrbMode = 'attach' | 'orbit' | 'off'

interface Shown {
  orb: Orb
  parts: WorldObject[]
}

interface Probe {
  from: number
  until: number
  sum: Vector[]
  count: number[]
}

export class OrbDisplay {
  mode: OrbMode = 'attach'
  /** style is the index into orbStyles each orb uses. */
  readonly style: Record<Orb, number> = { Q: 0, W: 0, E: 0 }
  /** report is what the last measurement found, for /invoker orbs. */
  report = 'not measured yet'

  private readonly wanted: (Orb | undefined)[] = [undefined, undefined, undefined]
  private readonly shown: (Shown | undefined)[] = [undefined, undefined, undefined]
  /** next is the slot the next orb replaces: the oldest. */
  private next = 0
  private version = -1
  private host?: number
  private probe?: Probe

  /**
   * frame keeps the floating orbs in step with the held ones (oldest first,
   * with the Orbs version that changes on every add) and with the model.
   * dead hides them.
   */
  frame(held: readonly Orb[], version: number, look: Look | undefined, now: number, dead: boolean): void {
    // Orbs first, on the model they were on; then a new model rebuilds them all once.
    if (version !== this.version) {
      const one = version === this.version + 1 && held.length === 3
      this.version = version
      if (one) this.push(held[2], now)
      else this.set(held, now)
    }
    const host = dead || this.mode === 'off' ? undefined : look?.modelEntity
    if (host !== this.host) {
      this.host = host
      this.rebuildAll(now)
    }
    if (this.host === undefined) return
    if (this.mode === 'orbit') this.circle(now)
    else if (this.probe) this.measure(now)
  }

  /** setMode switches between pinned, scripted and hidden orbs. */
  setMode(mode: OrbMode, now: number): void {
    this.mode = mode
    this.host = undefined // the next frame rebuilds on the model
    this.rebuildAll(now)
  }

  /** cycleStyle moves orb to its next look and rebuilds the orbs showing it. */
  cycleStyle(orb: Orb, now: number): OrbStyle {
    this.style[orb] = (this.style[orb] + 1) % orbStyles[orb].length
    for (let i = 0; i < 3; i++) if (this.wanted[i] === orb) this.build(i, now)
    return this.styleOf(orb)
  }

  styleOf(orb: Orb): OrbStyle {
    const styles = orbStyles[orb]
    return styles[this.style[orb] % styles.length]
  }

  /** clear removes every orb particle. */
  clear(): void {
    for (let i = 0; i < 3; i++) this.drop(i)
    this.host = undefined
  }

  /** push shows a new orb in place of the oldest, as Dota's orbs cycle. */
  private push(orb: Orb, now: number): void {
    const i = this.next
    this.next = (this.next + 1) % 3
    this.wanted[i] = orb
    this.build(i, now)
  }

  /** set shows held orbs (oldest first) from scratch. */
  private set(held: readonly Orb[], now: number): void {
    for (let i = 0; i < 3; i++) this.wanted[i] = held[i]
    this.next = held.length % 3
    this.rebuildAll(now)
  }

  private rebuildAll(now: number): void {
    for (let i = 0; i < 3; i++) this.build(i, now)
    if (this.host !== undefined && this.mode === 'attach' && this.shown.some(Boolean)) {
      const zero = () => ({ x: 0, y: 0, z: 0 })
      this.probe = {
        from: now + probe.wait,
        until: now + probe.wait + probe.seconds,
        sum: [zero(), zero(), zero()],
        count: [0, 0, 0],
      }
    }
  }

  private drop(i: number): void {
    for (const p of this.shown[i]?.parts ?? []) p.remove()
    this.shown[i] = undefined
  }

  /** build (re)creates slot i's particles on the model. */
  private build(i: number, now: number): void {
    this.drop(i)
    const orb = this.wanted[i]
    const host = this.host
    if (orb === undefined || host === undefined) return
    const at = entityPosition(host)?.position
    if (!at) return
    const parts: WorldObject[] = []
    const style = this.styleOf(orb)
    if (style.dota) {
      // A marker at the orb's point (pinned to the attachment, or moved in
      // script), and the orb flying to it from over his head.
      const orbiting = this.mode === 'orbit'
      const pin = orbiting ? marker(this.orbitPoint(i, now, at)) : marker(at, { parent: host })
      const pinEntity = pin?.entity()
      if (!pin || pinEntity === undefined) return
      if (!orbiting && !fireInput(pinEntity, 'SetParentAttachment', { text: attachments[i] })) {
        warnOnce(`SetParentAttachment ${attachments[i]} refused; try /invoker orbs orbit`)
      }
      parts.push(pin)
      for (const layer of style.layers) {
        const from = orbiting ? this.orbitPoint(i, now, at) : { ...at, z: at.z + flyFrom }
        const p = fx(layer, from, undefined, { ...(orbiting ? {} : { parent: host }), anchors: [{ index: 1, entity: pinEntity }] })
        if (p) parts.push(p)
      }
      this.shown[i] = { orb, parts }
      return
    }
    for (const layer of style.layers) {
      if (this.mode === 'orbit') {
        const p = fx(layer, this.orbitPoint(i, now, at))
        if (p) parts.push(p)
        continue
      }
      // Parent to the model (Modlock sends SetParent), then move onto the orb point.
      const p = fx(layer, at, undefined, { parent: host })
      if (!p) continue
      const entity = p.entity()
      if (entity === undefined || !fireInput(entity, 'SetParentAttachment', { text: attachments[i] })) {
        warnOnce(`SetParentAttachment ${attachments[i]} refused; try /invoker orbs orbit`)
      }
      parts.push(p)
    }
    this.shown[i] = { orb, parts }
  }

  private orbitPoint(i: number, now: number, center: Vector): Vector {
    const a = now * orbit.speed + (i * 2 * Math.PI) / 3
    return {
      x: center.x + Math.cos(a) * orbit.radius,
      y: center.y + Math.sin(a) * orbit.radius,
      z: center.z + orbit.height + Math.sin(now * 2.3 + i * 2.1) * orbit.bob,
    }
  }

  /** circle moves scripted orbs round the model. */
  private circle(now: number): void {
    const center = this.host !== undefined ? entityPosition(this.host)?.position : undefined
    if (!center) return
    for (let i = 0; i < 3; i++) {
      const shown = this.shown[i]
      if (!shown) continue
      const at = this.orbitPoint(i, now, center)
      for (const p of shown.parts) p.move(at)
    }
  }

  /**
   * measure averages where each pinned orb sits in the model's own frame
   * (x forward, y left, z up from his feet) and logs it. An orb on his feet
   * means the model took no pin, and the orbs switch to orbiting in script.
   */
  private measure(now: number): void {
    const p = this.probe
    const host = this.host
    if (!p || host === undefined || now < p.from) return
    const base = entityPosition(host)
    if (base) {
      for (let i = 0; i < 3; i++) {
        const entity = this.shown[i]?.parts[0]?.entity()
        const at = entity !== undefined ? entityPosition(entity)?.position : undefined
        if (!at) continue
        const level = rotateFlat({ x: at.x - base.position.x, y: at.y - base.position.y, z: 0 }, -base.facing.yaw)
        p.sum[i] = { x: p.sum[i].x + level.x, y: p.sum[i].y + level.y, z: p.sum[i].z + at.z - base.position.z }
        p.count[i]++
      }
    }
    if (now < p.until) return
    this.probe = undefined
    const lines: string[] = []
    let pinned = 0
    for (let i = 0; i < 3; i++) {
      const n = p.count[i]
      if (n === 0) continue
      const mean = { x: p.sum[i].x / n, y: p.sum[i].y / n, z: p.sum[i].z / n }
      if (Math.hypot(mean.x, mean.y, mean.z) > 5) pinned++
      lines.push(`${attachments[i]} (${mean.x.toFixed(0)}, ${mean.y.toFixed(0)}, ${mean.z.toFixed(0)})`)
    }
    if (lines.length === 0) return
    this.report = `pinned at ${lines.join(', ')} from his feet`
    log('[orbs]', this.report)
    if (pinned === 0) {
      this.report = `pins landed on his feet (${lines.join(', ')}); orbiting in script`
      log('[orbs] orb points not found on the model; orbiting in script')
      this.setMode('orbit', now)
    }
  }
}

