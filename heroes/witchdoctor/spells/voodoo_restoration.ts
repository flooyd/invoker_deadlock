// Voodoo Restoration: a toggle. While on, Witch Doctor's magic heals every
// allied hero within 650 by 50 a second, and himself by half that.
//
// Dota's top level: 650 radius, 50 a second, paid in mana each second (no
// mana here, so it's free; a 1 s cooldown stops flicking). Dota heals only
// the others; he heals himself at half rate here, or the toggle would do
// nothing when he plays alone. The look is Dota's witchdoctor_voodoo_restoration
// on him (CP1.x the radius, CP2 him) and witchdoctor_voodoo_restoration_heal
// on each ally healed, with Voodoo_Restoration (on), .Loop and .Off.
import { dotaSound, loopSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { dotaIcon } from '../../../hud/icons'
import { alliedHeroes } from '../../common'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const radius = 650
const perSecond = 50
const selfShare = 0.5
const tick = 0.5
const aura = dotaFx('particles/units/heroes/hero_witchdoctor/witchdoctor_voodoo_restoration.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const healed = dotaOnly('particles/units/heroes/hero_witchdoctor/witchdoctor_voodoo_restoration_heal.vpcf')
const SOUND = {
  on: dotaSound('Hero_WitchDoctor.Voodoo_Restoration', ''),
  loop: dotaSound('Hero_WitchDoctor.Voodoo_Restoration.Loop', ''),
  off: dotaSound('Hero_WitchDoctor.Voodoo_Restoration.Off', ''),
}

interface VoodooState {
  on: boolean
  next: number
  shown?: Played
  quiet: () => void
}

function voodooOf(hero: HeroRuntime): VoodooState {
  return hero.state<VoodooState>('voodoo', () => ({ on: false, next: 0, quiet: () => {} }))
}

function stop(hero: HeroRuntime, loud: boolean): void {
  const v = voodooOf(hero)
  if (v.on && loud) sound(hero.player.pawn()?.entity, SOUND.off)
  v.on = false
  v.shown?.remove()
  v.shown = undefined
  v.quiet()
  v.quiet = () => {}
  hero.note('voodoo_restoration', undefined)
}

export const voodooRestoration: SimpleSpell = {
  id: 'voodoo_restoration',
  name: 'Voodoo Restoration',
  short: `Toggle: heal allied heroes within ${radius}u by ${perSecond} a second (yourself by ${perSecond * selfShare}).`,
  cooldown: 1,
  color: '#e0c050',
  icon: dotaIcon('witch_doctor_voodoo_restoration'),
  anim: 'voodoo_restoration',
  animSeconds: 0.3,
  cast(ctx) {
    const v = voodooOf(ctx.hero)
    if (v.on) {
      stop(ctx.hero, true)
      return true
    }
    v.on = true
    v.next = ctx.now
    v.shown = play(aura, ctx.pawn.position, { parent: ctx.pawn.entity, points: { 1: { x: radius, y: radius, z: radius } }, follow: { 2: ctx.pawn.entity } })
    sound(ctx.pawn.entity, SOUND.on)
    v.quiet = loopSound(ctx.pawn.entity, SOUND.loop)
    ctx.hero.note('voodoo_restoration', 'ON')
    return true
  },
  frame(ctx) {
    const v = voodooOf(ctx.hero)
    if (!v.on || ctx.now < v.next) return
    v.next = ctx.now + tick
    for (const a of alliedHeroes(ctx.team, ctx.pawn.position, radius)) {
      const pawn = a.player.pawn()
      if (!pawn || pawn.health <= 0 || pawn.health >= pawn.maxHealth) continue
      const self = a.entity === ctx.pawn.entity
      a.player.heal(perSecond * tick * (self ? selfShare : 1))
      playIf(healed, a.position, { parent: a.entity, seconds: 1 })
    }
  },
  died(hero) {
    stop(hero, false)
  },
  dispose(hero) {
    stop(hero, false)
  },
}
