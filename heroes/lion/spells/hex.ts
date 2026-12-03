// Hex: Lion turns the enemy in front of him into a frog for 3.2 s. A frog
// can't attack or cast and hops along slowly (Dota's hexed units move at
// 140; about half speed here).
//
// Dota's top level: 650 range, 12 s cooldown. The frog is Dota's own
// (models/props_gameplay/frog.vmdl, built by scripts/particles.mjs --code),
// riding the unit while its own model is hidden; lion_spell_voodoo bursts as
// it changes (CP1 = the unit), with Hero_Lion.Voodoo and Hex.Target.
import { after, createModel, fireInput, holdModifierState, type WorldObject } from 'modlock'

import { resident } from '../../../core/resident'
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { declare, sound, warnOnce } from '../../../core/effects'
import { lookOnPawn, setEntityAlpha } from '../../../core/look'
import { dotaScale } from '../../../core/models.gen'
import { disarm, silence, slow } from '../../../core/status'
import { findTarget } from '../../../core/targeting'
import { unitOf } from '../../../mobs/ai'
import { dotaIcon } from '../../../hud/icons'
import { pickTarget } from '../../common'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const range = 650
const seconds = 3.2
const speedFactor = 0.5
const frog = declare('models/props_gameplay/frog.vmdl')
/** frogScale: Dota draws the hex frog about a creep's size. */
const frogScale = dotaScale * 1.6
const poof = dotaFx('particles/units/heroes/hero_lion/lion_spell_voodoo.vpcf', 'particles/abilities/inferno/inferno_afterburn_explode.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Lion.Voodoo', ''),
  target: dotaSound('Hero_Lion.Hex.Target', 'Damage.Receive.Poison'),
}

interface Frog {
  until: number
  model?: WorldObject
  /** restore shows the unit's own look again. */
  restore: () => void
}

function frogsOf(hero: HeroRuntime): Map<number, Frog> {
  return hero.state('hex', () => new Map<number, Frog>())
}

/** hide draws the unit's own look invisible (its Dota model, puppet or body) and returns how to undo it. */
function hide(entity: number): () => void {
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

function unfrog(f: Frog): void {
  f.model?.remove()
  f.model = undefined
  f.restore()
  f.restore = () => {}
}

export const hex: SimpleSpell = {
  id: 'hex',
  name: 'Hex',
  short: `Turn the enemy in front into a frog for ${seconds}s: no attacks, no spells, half speed.`,
  cooldown: 12,
  color: '#7fbf5a',
  icon: dotaIcon('lion_voodoo'),
  anim: 'voodoo_anim',
  animSeconds: 0.5,
  cast(ctx) {
    const target = pickTarget(ctx, range, 12)
    if (!target) return 'No enemy to hex'
    const frogs = frogsOf(ctx.hero)
    const old = frogs.get(target.entity)
    if (old) unfrog(old)
    disarm(target.entity, seconds)
    silence(target.entity, seconds)
    slow(target.entity, seconds, speedFactor)
    play(poof, target.position, { points: { 1: target.position }, seconds: 2 })
    sound(ctx.pawn.entity, SOUND.cast)
    sound(target.entity, SOUND.target)
    const f: Frog = { until: ctx.now + seconds, restore: () => {} }
    if (resident(frog)) {
      const model = createModel({ resource: frog, position: target.position, facing: { pitch: 0, yaw: 0, roll: 0 }, scale: frogScale })
      const entity = model?.entity()
      if (model && entity !== undefined && fireInput(entity, 'SetParent', { text: '!activator' }, target.entity)) {
        f.model = model
        f.restore = hide(target.entity)
      } else {
        model?.remove()
        warnOnce('the hex frog would not ride its unit')
      }
    } else warnOnce(`${frog} is not loaded: run node scripts/particles.mjs --code and restart`)
    frogs.set(target.entity, f)
    const team = ctx.team
    // A unit that dies a frog turns back as it falls.
    after(seconds, () => {
      const now = frogs.get(target.entity)
      if (now === f) {
        unfrog(f)
        frogs.delete(target.entity)
        if (findTarget(team, target.entity)) play(poof, target.position, { seconds: 1.5 })
      }
    })
    return true
  },
  frame(ctx) {
    const frogs = frogsOf(ctx.hero)
    for (const [entity, f] of frogs) {
      if (ctx.now < f.until && findTarget(ctx.team, entity)) continue
      unfrog(f)
      frogs.delete(entity)
    }
  },
  dispose(hero) {
    for (const f of frogsOf(hero).values()) unfrog(f)
    frogsOf(hero).clear()
  },
}
