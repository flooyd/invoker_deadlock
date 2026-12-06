// Bramble Maze: Dark Willow throws a seed at the crosshair; 0.3 s later a
// maze of eight brambles grows in a 500 circle there. The first enemy to
// touch a bramble (90 from it) is caught: rooted for 2.5 s and burned 65 a
// second while held, and that bramble withers. Untouched brambles stand 12 s.
//
// Dota's top level: 1300 range, 0.3 s cast point, 500 radius, 8 brambles,
// 12 s, 90 latch radius, 2.5 s root, 65 damage a tick, 22 s cooldown (16
// here, a shooter's pace). Dota's latch damage ticks over the root; here it
// is 65 a second for the 2.5 s (about 160). The look is Dota's:
// dark_willow_bramble_precast where it lands (CP3 the centre),
// dark_willow_bramble on each bramble, dark_willow_bramble_root on a caught
// unit (CP3 the unit), with Brambles.Cast, Bramble.Spawn, Bramble.Target and
// Bramble.Destroy.
import { dotaSound } from '../../../core/dotasound'
import { dotaFx, dotaOnly, play, playIf, type Played } from '../../../core/dotafx'
import { addTicker, sound, soundAtPoint } from '../../../core/effects'
import { add, flatDistance } from '../../../core/math'
import { floorAt } from '../../../core/aim'
import { root } from '../../../core/status'
import { findTarget, inRadius } from '../../../core/targeting'
import { dotaIcon } from '../../../hud/icons'
import { groundPoint } from '../../common'
import { hurt } from '../../spell'
import type { SimpleSpell } from '../../simple'

const range = 1300
const delay = 0.3
const radius = 500
const count = 8
const seconds = 12
const latch = 90
const rootSeconds = 2.5
const perSecond = 65
const precast = dotaOnly('particles/units/heroes/hero_dark_willow/dark_willow_bramble_precast.vpcf')
const bramble = dotaFx('particles/units/heroes/hero_dark_willow/dark_willow_bramble.vpcf', 'particles/abilities/inferno/inferno_napalm_debuff.vpcf')
const caught = dotaOnly('particles/units/heroes/hero_dark_willow/dark_willow_bramble_root.vpcf')
const SOUND = {
  cast: dotaSound('Hero_DarkWillow.Brambles.Cast', 'Inferno.FireBomb.Cast'),
  spawn: dotaSound('Hero_DarkWillow.Bramble.Spawn', ''),
  target: dotaSound('Hero_DarkWillow.Bramble.Target', 'Damage.Receive.Poison'),
  wither: dotaSound('Hero_DarkWillow.Bramble.Destroy', ''),
}

/** grown are the brambles standing now, so a death or a hero swap can clear them. */
const grown = new Set<{ at: { x: number; y: number; z: number }; fx: Played; until: number }>()

export const brambleMaze: SimpleSpell = {
  id: 'bramble_maze',
  name: 'Bramble Maze',
  short: `A maze of ${count} brambles in ${radius}u at the crosshair for ${seconds}s: the first enemy to touch each is rooted ${rootSeconds}s and takes ${perSecond}/s.`,
  cooldown: 16,
  color: '#7a4fbf',
  icon: dotaIcon('dark_willow_bramble_maze'),
  anim: 'cast1_bramble',
  animSeconds: 0.7,
  cast(ctx) {
    const center = groundPoint(ctx, range)
    const { player, team } = ctx
    playIf(precast, center, { points: { 3: center }, seconds: delay + 0.6 })
    sound(ctx.pawn.entity, SOUND.cast)
    const t0 = ctx.now
    let started = false
    const mine = new Set<{ at: { x: number; y: number; z: number }; fx: Played; until: number }>()
    addTicker((now) => {
      if (!started) {
        if (now - t0 < delay) return true
        started = true
        // Dota's maze: one bramble in the middle's ring, the rest round it.
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2
          const r = i % 2 ? radius * 0.85 : radius * 0.45
          const want = add(center, { x: Math.cos(a) * r, y: Math.sin(a) * r, z: 0 })
          const at = floorAt(add(want, { x: 0, y: 0, z: 80 }), 0, 200) ?? want
          const fx = play(bramble, at, { seconds: seconds + 1 })
          const b = { at, fx, until: now + seconds }
          mine.add(b)
          grown.add(b)
        }
        soundAtPoint(center, SOUND.spawn, 2)
      }
      for (const b of [...mine]) {
        if (now >= b.until) {
          b.fx.remove()
          mine.delete(b)
          grown.delete(b)
          continue
        }
        const victim = inRadius(team, b.at, latch)[0]
        if (!victim) continue
        // Caught: the bramble latches on and withers.
        b.fx.remove()
        mine.delete(b)
        grown.delete(b)
        soundAtPoint(b.at, SOUND.wither, 2)
        sound(victim.entity, SOUND.target)
        root(victim.entity, rootSeconds)
        playIf(caught, victim.position, { parent: victim.entity, points: { 3: victim.position }, seconds: rootSeconds })
        let held = 0
        let tick = 0
        addTicker((_t, dt) => {
          held += dt
          tick += dt
          if (tick >= 0.5) {
            tick -= 0.5
            if (findTarget(team, victim.entity)) hurt(player, victim.entity, perSecond * 0.5, 'Bramble Maze')
          }
          return held < rootSeconds && flatDistance(victim.position, b.at) < 2000
        })
      }
      return mine.size > 0
    })
    return true
  },
  dispose() {
    for (const b of grown) b.fx.remove()
    grown.clear()
  },
}
