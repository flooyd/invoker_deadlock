// A headless rehearsal of every hero's battle moves (cinema/moves.ts), for
// the cinema test (`modlock dev --no-game -- cinematest`): each hero stands
// across from a Pudge and casts its two spells and its finisher at him. No
// camera, nothing drawn; it checks that every move's code runs (no battle
// errors) and that each finisher fells its target.
import { log, type Vector } from 'modlock'

import { addTicker } from '../core/effects'
import { add, forward, scale } from '../core/math'
import type { DotaModelName } from '../core/models.gen'
import { dotaPuppet, Puppet } from '../core/puppet'
import { Battle, type FighterSpec } from './battle'
import type { Stagehand } from './clip'
import { kits } from './moves'
import type { Mark } from './stage'

interface Pair {
  readonly hero: string
  readonly battle: Battle
  readonly hand: () => Stagehand
  readonly puppets: Puppet[]
}

/**
 * rehearse stands every hero with battle moves in a row from `at` along yaw,
 * each across from a Pudge, runs their moves, logs what happened, and calls
 * done when it's over.
 */
export function rehearse(at: Vector, yaw: number, modelOf: (hero: string) => DotaModelName | undefined, done?: () => void): void {
  const along = forward({ pitch: 0, yaw, roll: 0 })
  const across = forward({ pitch: 0, yaw: yaw + 90, roll: 0 })
  const pudge = modelOf('pudge')
  const pairs: Pair[] = []
  let now = 0
  Object.keys(kits).forEach((hero, i) => {
    const model = modelOf(hero)
    if (!model || !pudge) return log('[rehearsal]', hero, 'has no model')
    const me = add(at, scale(along, i * 260))
    const foe = add(me, scale(across, 380))
    const marks = new Map<string, Mark>([
      ['a1', { at: me, yaw: yaw + 90 }],
      ['b1', { at: foe, yaw: yaw - 90 }],
    ])
    const specs: FighterSpec[] = [
      { slot: 'a1', hero, name: hero, model, side: 'a', height: 60 },
      { slot: 'b1', hero: 'pudge', name: 'Pudge', model: pudge, side: 'b', height: 66 },
    ]
    const puppets = new Map<string, Puppet>()
    for (const [slot, m] of marks) {
      const p = Puppet.stand(dotaPuppet(slot === 'a1' ? model : pudge), m.at, { pitch: 0, yaw: m.yaw, roll: 0 })
      if (p) puppets.set(slot, p)
    }
    const battle = new Battle(specs, marks)
    const scene = { stage: { center: me, yaw }, marks, cast: new Map() }
    const hand = (): Stagehand => ({ scene, puppets, now, voice: () => {} })
    pairs.push({ hero, battle, hand, puppets: [...puppets.values()] })
  })
  log('[rehearsal]', pairs.length, 'heroes;', pairs.reduce((n, p) => n + p.puppets.length, 0), 'models stood')
  const script: [number, (p: Pair) => void][] = [
    [1, (p) => cast(p, 0)],
    [4.5, (p) => cast(p, 1)],
    [8, (p) => cast(p, 'finisher')],
  ]
  let t0: number | undefined
  let step = 0
  addTicker((t) => {
    now = t
    t0 ??= t
    const run = t - t0
    while (step < script.length && run >= script[step][0]) {
      for (const p of pairs) {
        p.battle.sync(p.hand())
        script[step][1](p)
      }
      step++
    }
    for (const p of pairs) p.battle.frame(p.hand())
    if (run < 14) return true
    for (const p of pairs) {
      const foe = p.battle.fighter('b1')
      log('[rehearsal]', p.hero, `errors ${p.battle.errors}`, foe?.alive === false ? 'finisher felled the foe' : 'FOE STILL STANDING')
      p.battle.end()
      for (const puppet of p.puppets) puppet.remove()
    }
    log('[rehearsal] done')
    done?.()
    return false
  })
}

function cast(p: Pair, which: 0 | 1 | 'finisher'): void {
  const kit = kits[p.hero]
  const me = p.battle.fighter('a1')
  const foe = p.battle.fighter('b1')
  if (!kit || !me || !foe) return
  const move = which === 'finisher' ? kit.finisher : kit.spells[which]
  p.battle.cast(me, move, foe, which === 'finisher')
}
