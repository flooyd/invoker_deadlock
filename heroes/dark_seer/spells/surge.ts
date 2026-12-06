// Surge: Dark Seer charges the allied hero under the crosshair (else
// himself) with power: for 6 s it runs at full speed.
//
// Dota's top level: 600 cast range, 6 s, 550 movement speed (the maximum),
// unslowable, a basic dispel-able buff, 0.4 s cast point, 9 s cooldown
// (kept). Here it is Deadlock's speed boost (core/status haste), given 1 s at
// a time every 0.5 s while it lasts: a fixed boost, not Dota's 550. The
// mod's slows on heroes are game modifiers it can't take away, so
// "can't be slowed" isn't ported. On himself his model runs Dota's
// surge_run_anim. The look is Dota's dark_seer_surge on the unit (its
// trail), with Hero_Dark_Seer.Surge.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, play } from '../../../core/dotafx'
import { addTicker, sound } from '../../../core/effects'
import { haste } from '../../../core/status'
import type { LookOptions } from '../../../core/look'
import { dotaIcon } from '../../../hud/icons'
import { bodyAt, friendUnderAim } from '../bodies'
import type { HeroRuntime, SimpleSpell } from '../../simple'

const range = 600
const seconds = 6
const every = 0.5
const surgeFx = dotaFx('particles/units/heroes/hero_dark_seer/dark_seer_surge.vpcf', 'particles/abilities/pocket/pocket_satchel_detonation.vpcf')
const SOUND = {
  surge: dotaSound('Hero_Dark_Seer.Surge', 'Abrams.Melee.Swing'),
}

interface Surging {
  /** until is when his own surge (the surge run) ends; 0 when it isn't on. */
  until: number
  /** own is his look's options before the surge run. */
  own?: LookOptions
}

function surgingOf(hero: HeroRuntime): Surging {
  return hero.state<Surging>('surge', () => ({ until: 0 }))
}

/** runFast swaps his run for Dota's surge run (the look reads its options every frame), or puts it back. */
function runFast(hero: HeroRuntime, on: boolean): void {
  const look = hero.look
  const s = surgingOf(hero)
  if (!look) return
  if (on) {
    s.own ??= look.options
    look.options = { ...s.own, run: 'surge_run_anim' }
  } else if (s.own) {
    if (look.options.run === 'surge_run_anim') look.options = s.own
    s.own = undefined
  }
}

export const surge: SimpleSpell = {
  id: 'surge',
  name: 'Surge',
  short: `Charge the ally under the crosshair (else yourself): full speed for ${seconds}s.`,
  cooldown: 9,
  color: '#9dff8a',
  icon: dotaIcon('dark_seer_surge'),
  anim: 'surge_anim',
  animSeconds: 0.5,
  cast(ctx) {
    const friend = friendUnderAim(ctx, range, false)
    const until = ctx.now + seconds
    sound(friend.entity, SOUND.surge)
    play(surgeFx, friend.position, { parent: friend.entity, seconds })
    haste(friend.entity, 1)
    let next = ctx.now + every
    addTicker((now) => {
      if (now >= until || !bodyAt(friend.entity)) return false
      if (now >= next) {
        next += every
        haste(friend.entity, Math.min(1, until - now))
      }
      return true
    })
    if (friend.entity === ctx.pawn.entity) {
      surgingOf(ctx.hero).until = until
      runFast(ctx.hero, true)
    }
    return true
  },
  frame(ctx) {
    const s = surgingOf(ctx.hero)
    if (s.until === 0) return
    if (ctx.now >= s.until) {
      s.until = 0
      runFast(ctx.hero, false)
      ctx.hero.note('surge', undefined)
      return
    }
    ctx.hero.note('surge', `${Math.ceil(s.until - ctx.now)}s`)
  },
  died(hero) {
    surgingOf(hero).until = 0
    runFast(hero, false)
    hero.note('surge', undefined)
  },
  dispose(hero) {
    surgingOf(hero).until = 0
    runFast(hero, false)
    hero.note('surge', undefined)
  },
}
