// Ion Shell: Dark Seer wraps a friend in a bristling shell for 26 s: the
// allied hero under the crosshair, else one of his side's units there (a
// replica from Wall of Replica, a summon), else himself. The shell hurts
// every enemy within 275 of its bearer for 90 a second.
//
// Dota's top level: 800 cast range, 275 radius, 90 damage a second (ticks of
// 0.2 s; 0.5 s here, 45 each), 26 s, 0.2 s cast point, 9 s cooldown (kept).
// Shells on different units stack; a new shell on the same unit replaces
// it. In Dota it can also go on an enemy; here it goes to friends only, the
// way it is played (the crosshair is on enemies for everything else). The
// shell outlives Dark Seer's death, as Dota's does, and ends with its
// bearer. The look is Dota's dark_seer_ion_shell on the bearer and
// dark_seer_ion_shell_damage from the bearer to each unit it hurts, with
// Hero_Dark_Seer.Ion_Shield_Start, _lp (repeated, the converted loop plays
// once) and _end.
import { dotaSound, repeatSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { addTicker, sound } from '../../../core/effects'
import { inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { bodyAt, friendUnderAim } from '../bodies'
import { hurt } from '../../spell'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const range = 800
const radius = 275
const perSecond = 90
const tick = 0.5
const seconds = 26
/** loopSeconds is Ion_Shield_lp's length, when it is played again. */
const loopSeconds = 5.3
const shellFx = dotaFx('particles/units/heroes/hero_dark_seer/dark_seer_ion_shell.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const zapFx = dotaOnly('particles/units/heroes/hero_dark_seer/dark_seer_ion_shell_damage.vpcf')
const SOUND = {
  start: dotaSound('Hero_Dark_Seer.Ion_Shield_Start', 'Abrams.Melee.Swing'),
  loop: dotaSound('Hero_Dark_Seer.Ion_Shield_lp', ''),
  end: dotaSound('Hero_Dark_Seer.Ion_Shield_end', ''),
}

interface Shell {
  readonly bearer: number
  readonly until: number
  look?: Played
  quiet: () => void
  ended: boolean
}

function shellsOf(hero: HeroRuntime): { on: Shell[] } {
  return hero.state('ion_shell', () => ({ on: [] as Shell[] }))
}

function end(s: Shell, loud: boolean): void {
  if (s.ended) return
  s.ended = true
  s.look?.remove()
  s.quiet()
  if (loud && bodyAt(s.bearer)) sound(s.bearer, SOUND.end)
}

export const ionShell: SimpleSpell = {
  id: 'ion_shell',
  name: 'Ion Shell',
  short: `Shell an ally (or a unit of yours) under the crosshair, else yourself, for ${seconds}s: ${perSecond} dmg a second to enemies within ${radius}u of it.`,
  cooldown: 9,
  color: '#c78bff',
  icon: dotaIcon('dark_seer_ion_shell'),
  anim: 'ion_shell_anim',
  animSeconds: 0.5,
  cast(ctx) {
    const { player, team } = ctx
    const friend = friendUnderAim(ctx, range, true)
    const shells = shellsOf(ctx.hero)
    for (const old of shells.on) if (old.bearer === friend.entity) end(old, false)
    shells.on = shells.on.filter((s) => !s.ended)
    const s: Shell = {
      bearer: friend.entity,
      until: ctx.now + seconds,
      look: play(shellFx, friend.position, { parent: friend.entity, points: { 1: { x: 50, y: 50, z: 50 } } }),
      quiet: repeatSound(friend.entity, SOUND.loop, loopSeconds),
      ended: false,
    }
    shells.on.push(s)
    sound(friend.entity, SOUND.start)
    let next = 0
    addTicker((now) => {
      if (s.ended) return false
      const at = bodyAt(s.bearer)
      if (!at || now >= s.until) {
        end(s, true)
        return false
      }
      if (next === 0) next = now + tick
      if (now < next) return true
      next += tick
      for (const t of inRadius(team, at, radius)) {
        if (t.entity === s.bearer) continue
        playIf(zapFx, at, { parent: s.bearer, follow: { 1: t.entity }, seconds: 0.6 })
        hurt(player, t.entity, perSecond * tick, 'Ion Shell')
      }
      return true
    })
    return true
  },
  frame(ctx) {
    const shells = shellsOf(ctx.hero)
    shells.on = shells.on.filter((s) => !s.ended)
    const mine = shells.on.length
    ctx.hero.note('ion_shell', mine ? `${mine}` : undefined)
  },
  dispose(hero) {
    for (const s of shellsOf(hero).on) end(s, false)
    shellsOf(hero).on = []
    hero.note('ion_shell', undefined)
  },
}
