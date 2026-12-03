// Press The Attack: Legion Commander rallies a friendly hero (the one under
// the crosshair, else herself). It is cleansed of disables (a strong dispel),
// and for 5 s it runs faster and regenerates 60 health a second.
//
// Dota's top level: 700 range, 13 s cooldown, 22% move speed (Deadlock's
// speed boost here), 60 regen. The dispel ends the mod's stuns, slows, roots
// and silences (core/status cleanse). The look is Dota's
// legion_commander_press on the target, with Hero_LegionCommander.PressTheAttack.
import type { Player, Vector } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { cleanse, haste } from '../../../core/status'
import { dotaIcon } from '../../../hud/icons'
import { alliedHeroes } from '../../common'
import type { HeroRuntime, SimpleSpell, SimpleSpellContext } from '../../simple'

const range = 700
const seconds = 5
const regen = 60
const tick = 0.25
const press = dotaFx('particles/units/heroes/hero_legion_commander/legion_commander_press.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const pressSound = dotaSound('Hero_LegionCommander.PressTheAttack', '')

interface Pressed {
  player: Player
  entity: number
  until: number
  next: number
  shown?: Played
}

function pressedOf(hero: HeroRuntime): { on: Pressed[] } {
  return hero.state('press_the_attack', () => ({ on: [] as Pressed[] }))
}

/** allyUnderAim is the allied hero nearest the aim line within range (4°), else the caster. */
function allyUnderAim(ctx: SimpleSpellContext): { player: Player; entity: number; position: Vector } {
  const eye = ctx.pawn.eyePosition
  const dir = ctx.aim(range).dir
  let best: { player: Player; entity: number; position: Vector } | undefined
  let bestAngle = 6
  for (const a of alliedHeroes(ctx.team, ctx.pawn.position, range)) {
    if (a.entity === ctx.pawn.entity) continue
    const d = { x: a.position.x - eye.x, y: a.position.y - eye.y, z: a.position.z + 50 - eye.z }
    const len = Math.hypot(d.x, d.y, d.z)
    const cos = (d.x * dir.x + d.y * dir.y + d.z * dir.z) / Math.max(len, 1)
    const angle = (Math.acos(Math.min(1, cos)) * 180) / Math.PI
    if (angle < bestAngle) {
      best = a
      bestAngle = angle
    }
  }
  return best ?? { player: ctx.player, entity: ctx.pawn.entity, position: ctx.pawn.position }
}

function clear(hero: HeroRuntime): void {
  const s = pressedOf(hero)
  for (const p of s.on) p.shown?.remove()
  s.on = []
  hero.note('press_the_attack', undefined)
}

export const pressTheAttack: SimpleSpell = {
  id: 'press_the_attack',
  name: 'Press The Attack',
  short: `Dispel a friendly hero (or yourself): faster and +${regen} health a second for ${seconds}s.`,
  cooldown: 13,
  color: '#f3d36b',
  icon: dotaIcon('legion_commander_press_the_attack'),
  anim: 'legion_commander_press_anim',
  animSeconds: 0.5,
  cast(ctx) {
    const who = allyUnderAim(ctx)
    const s = pressedOf(ctx.hero)
    const old = s.on.find((p) => p.entity === who.entity)
    old?.shown?.remove()
    s.on = s.on.filter((p) => p !== old)
    cleanse(who.entity)
    haste(who.entity, seconds)
    s.on.push({
      player: who.player,
      entity: who.entity,
      until: ctx.now + seconds,
      next: ctx.now,
      shown: play(press, who.position, { parent: who.entity, points: { 1: who.position, 2: who.position, 3: who.position } }),
    })
    sound(who.entity, pressSound)
    if (who.entity !== ctx.pawn.entity) ctx.hero.say('Pressed an ally', 1)
    return true
  },
  frame(ctx) {
    const s = pressedOf(ctx.hero)
    if (s.on.length === 0) return
    for (const p of s.on) {
      if (ctx.now >= p.until) {
        p.shown?.remove()
        continue
      }
      if (ctx.now < p.next) continue
      p.next = ctx.now + tick
      const pawn = p.player.pawn()
      if (pawn && pawn.entity === p.entity && pawn.health > 0 && pawn.health < pawn.maxHealth) p.player.heal(regen * tick)
    }
    s.on = s.on.filter((p) => ctx.now < p.until)
    const mine = s.on.find((p) => p.entity === ctx.pawn.entity)
    ctx.hero.note('press_the_attack', mine ? `${Math.ceil(mine.until - ctx.now)}s` : undefined)
  },
  died(hero) {
    clear(hero)
  },
  dispose(hero) {
    clear(hero)
  },
}
