// Aphotic Shield: Abaddon wraps himself, or the allied hero under the
// crosshair, in dark energy for 12 s: a strong dispel, and a barrier that
// soaks 210 damage. When the barrier breaks or runs out it bursts, dealing
// 210 to every enemy within 675.
//
// Dota's top level: 550 range, 12 s, 210 barrier, a 675 burst of the full
// barrier, 7 s cooldown (9 here). The mod hears damage only to the hero
// casting, so on an ally the barrier is a 210 heal that bursts when it
// expires. The look is Dota's abaddon_aphotic_shield on the unit (CP1.x its
// size) and abaddon_aphotic_shield_explosion at the burst, with
// AphoticShield.Cast, .Loop and .Destroy.
import { after, type Player, type Vector } from 'modlock'

import { dotaSound, loopSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { sound, soundAtPoint } from '../../../core/effects'
import { cleanse } from '../../../core/status'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { alliedHeroes, groundPoint } from '../../common'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const range = 550
const seconds = 12
const barrier = 210
const burstRadius = 675
const shell = dotaFx('particles/units/heroes/hero_abaddon/abaddon_aphotic_shield.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const blast = dotaOnly('particles/units/heroes/hero_abaddon/abaddon_aphotic_shield_explosion.vpcf')
const SOUND = {
  cast: dotaSound('Hero_Abaddon.AphoticShield.Cast', 'Abrams.Melee.Swing'),
  loop: dotaSound('Hero_Abaddon.AphoticShield.Loop', ''),
  destroy: dotaSound('Hero_Abaddon.AphoticShield.Destroy', 'Damage.Send.Crit'),
}

interface ShieldState {
  left: number
  until: number
  shown?: Played
  quiet: () => void
}

function shieldOf(hero: HeroRuntime): ShieldState {
  return hero.state<ShieldState>('aphotic', () => ({ left: 0, until: 0, quiet: () => {} }))
}

/** burst blows a shield up at `at`: the barrier's full amount to enemies around. */
function burst(player: Player, team: number, at: Vector): void {
  playIf(blast, at, { points: { 5: at }, seconds: 2 })
  soundAtPoint(at, SOUND.destroy, 2)
  for (const t of inRadius(team, at, burstRadius)) hurt(player, t.entity, barrier, 'Aphotic Shield')
}

function drop(hero: HeroRuntime, blow: boolean): void {
  const s = shieldOf(hero)
  if (s.until === 0) return
  s.until = 0
  s.left = 0
  s.shown?.remove()
  s.shown = undefined
  s.quiet()
  s.quiet = () => {}
  hero.note('aphotic_shield', undefined)
  const pawn = hero.player.pawn()
  if (blow && pawn) burst(hero.player, pawn.team, pawn.position)
}

export const aphoticShield: SimpleSpell = {
  id: 'aphotic_shield',
  name: 'Aphotic Shield',
  short: `Dispel and shield you (or an ally under the crosshair) for ${seconds}s: soaks ${barrier}, then bursts for ${barrier} within ${burstRadius}u.`,
  cooldown: 9,
  color: '#6a5acd',
  icon: dotaIcon('abaddon_aphotic_shield'),
  anim: 'shield_cast_anim',
  animSeconds: 0.4,
  cast(ctx) {
    const friend = alliedHeroes(ctx.team, groundPoint(ctx, range), 200).find((a) => a.entity !== ctx.pawn.entity)
    sound(ctx.pawn.entity, SOUND.cast)
    if (friend) {
      cleanse(friend.entity)
      friend.player.heal(barrier)
      play(shell, friend.position, { parent: friend.entity, points: { 1: { x: 70, y: 70, z: 70 } }, seconds })
      const { player, team } = ctx
      after(seconds, () => {
        const at = friend.player.pawn()?.position
        if (at) burst(player, team, at)
      })
      return true
    }
    drop(ctx.hero, false)
    cleanse(ctx.pawn.entity)
    const s = shieldOf(ctx.hero)
    s.left = barrier
    s.until = ctx.now + seconds
    s.shown = play(shell, ctx.pawn.position, { parent: ctx.pawn.entity, points: { 1: { x: 80, y: 80, z: 80 } } })
    s.quiet = loopSound(ctx.pawn.entity, SOUND.loop)
    ctx.hero.note('aphotic_shield', `${barrier}`)
    return true
  },
  incoming(amount, _hit, ctx) {
    const s = shieldOf(ctx.hero)
    if (ctx.now >= s.until || s.left <= 0) return amount
    const soaked = Math.min(s.left, amount)
    s.left -= soaked
    ctx.hero.note('aphotic_shield', `${Math.round(s.left)}`)
    if (s.left <= 0) drop(ctx.hero, true)
    return amount - soaked
  },
  frame(ctx) {
    const s = shieldOf(ctx.hero)
    if (s.until > 0 && ctx.now >= s.until) drop(ctx.hero, true)
  },
  died(hero) {
    drop(hero, false)
  },
  dispose(hero) {
    drop(hero, false)
  },
}
