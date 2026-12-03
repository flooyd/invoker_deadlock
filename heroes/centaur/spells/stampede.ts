// Stampede: Centaur leads every allied hero into a charge for 4.5 s: all run
// at top speed, and each enemy they run through (once) is trampled for 250%
// of his strength and stopped dead for 3 s.
//
// Dota's top level: 4.5 s, every allied hero on the map, 2.5 x strength
// (250 at the mod's 100 strength), 100% slow for 3 s, 105 trample radius,
// 90 s cooldown (70 here). The speed is Deadlock's speed boost; the trample
// radius is 160 here, as the mod's units have no collision size. The look
// is Dota's centaur_stampede_cast as it starts and centaur_stampede_haste on
// every runner, with Stampede.Cast, Stampede.Movement and Stampede.Stun.
import { pawns } from 'modlock'

import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { sound } from '../../../core/effects'
import { haste, slow } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell } from '../../simple'
import { strength } from './strength'

const seconds = 4.5
const damage = 2.5 * strength
const trample = 160
const stopSeconds = 3
const cast = dotaFx('particles/units/heroes/hero_centaur/centaur_stampede_cast.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const running = dotaOnly('particles/units/heroes/hero_centaur/centaur_stampede_haste.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Centaur.Stampede.Cast', 'Abrams.Melee.Swing', 'ult'),
  run: dotaSound('Hero_Centaur.Stampede.Movement', ''),
  stun: dotaSound('Hero_Centaur.Stampede.Stun', 'Damage.Send.Crit'),
}

interface StampedeState {
  until: number
  nextHaste: number
  trampled: Set<number>
  shown: Played[]
}

function stampedeOf(hero: HeroRuntime): StampedeState {
  return hero.state<StampedeState>('stampede', () => ({ until: 0, nextHaste: 0, trampled: new Set(), shown: [] }))
}

function halt(hero: HeroRuntime): void {
  const s = stampedeOf(hero)
  for (const p of s.shown) p.remove()
  s.shown = []
  s.trampled.clear()
  s.until = 0
  hero.note('stampede', undefined)
}

/** runners are the living heroes of the team (Centaur and every ally). */
function runners(team: number): { entity: number; position: { x: number; y: number; z: number } }[] {
  return pawns()
    .filter(({ pawn }) => pawn.team === team && pawn.health > 0)
    .map(({ pawn }) => ({ entity: pawn.entity, position: pawn.position }))
}

export const stampede: SimpleSpell = {
  id: 'stampede',
  name: 'Stampede',
  short: `${seconds}s charge for you and every ally: top speed, and each enemy run through takes ${damage} and is stopped ${stopSeconds}s.`,
  cooldown: 70,
  color: '#deb887',
  icon: dotaIcon('centaur_stampede'),
  anim: 'ulti',
  animSeconds: 0.5,
  cast(ctx) {
    halt(ctx.hero)
    const s = stampedeOf(ctx.hero)
    s.until = ctx.now + seconds
    play(cast, ctx.pawn.position, { seconds: 2 })
    sound(ctx.pawn.entity, SOUND.cast)
    for (const r of runners(ctx.team)) {
      const shown = playIf(running, r.position, { parent: r.entity, seconds })
      if (shown) s.shown.push(shown)
      sound(r.entity, SOUND.run)
    }
    return true
  },
  frame(ctx) {
    const s = stampedeOf(ctx.hero)
    if (s.until === 0) return
    if (ctx.now >= s.until) return halt(ctx.hero)
    ctx.hero.note('stampede', `${Math.ceil(s.until - ctx.now)}s`)
    const all = runners(ctx.team)
    if (ctx.now >= s.nextHaste) {
      s.nextHaste = ctx.now + 0.25
      for (const r of all) haste(r.entity, 0.4)
    }
    for (const r of all) {
      for (const t of inRadius(ctx.team, r.position, trample)) {
        if (s.trampled.has(t.entity)) continue
        s.trampled.add(t.entity)
        sound(t.entity, SOUND.stun)
        hurt(ctx.player, t.entity, damage, 'Stampede')
        slow(t.entity, stopSeconds, 0)
      }
    }
  },
  died(hero) {
    halt(hero)
  },
  dispose(hero) {
    halt(hero)
  },
}
