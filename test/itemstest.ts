// modlock dev --no-game -- itemstest: a bot uses every Dota item (items/) in
// turn at a brute 500 in front of it, and logs what each did.
import { addBot, log, trace } from 'modlock'

import { floorAt } from '../core/aim'
import { add, forward, normalize3, scale, sub } from '../core/math'
import { isSpellImmune } from '../core/status'
import { resetTally, tallyReport } from '../heroes/spell'
import type { ItemContext } from '../items/items'
import { items } from '../items/items'
import { spawnUnit } from '../mobs/ai'
import { kinds } from '../mobs/kinds'
import { mobTeam } from '../mobs/spawner'

export function itemsTest(after: (s: number, fn: () => void) => void, now: () => number): void {
  resetTally()
  const bot = addBot({ name: 'ItemBot', team: 2, hero: 'hero_atlas' })
  if (!bot) return log('[itemstest] bot refused')
  after(6, () => {
    items.forEach((item, i) => {
      after(i * 2.5, () => {
        const pawn = bot.pawn()
        if (!pawn || pawn.health <= 0) return log('[itemstest]', item.id, 'bot dead')
        const ahead = forward({ pitch: 0, yaw: pawn.eyeAngles.yaw, roll: 0 })
        const spot = floorAt(add(pawn.position, scale(ahead, 500)), 200, 400) ?? add(pawn.position, scale(ahead, 500))
        const brute = spawnUnit(kinds.brute, mobTeam, spot)
        const chest = add(spot, { x: 0, y: 0, z: 50 })
        const before = pawn.position
        after(0.3, () => {
          const p = bot.pawn()!
          const ctx: ItemContext = {
            player: bot,
            pawn: p,
            now: now(),
            team: p.team,
            playAnim: () => {},
            hitAt: -Infinity,
            refresh: () => log('[itemstest] refresh called'),
            aim: (range) => {
              const origin = p.eyePosition
              const dir = normalize3(sub(chest, origin))
              const end = add(origin, scale(dir, range))
              const hit = trace({ start: origin, end, ignore: [p.entity] })
              return hit ? { origin, dir, point: hit.position, entity: hit.entity, hit: true } : { origin, dir, point: end, entity: 0, hit: false }
            },
          }
          const r = item.use(ctx)
          after(1.2, () => {
            const q = bot.pawn()
            const moved = q ? Math.round(Math.hypot(q.position.x - before.x, q.position.y - before.y)) : -1
            log('[itemstest]', item.id, r === true ? 'used' : `refused: ${r}`, 'moved', moved, 'immune', q ? isSpellImmune(q.entity) : '-', 'brute hp', brute?.npc.read()?.health ?? 'gone')
          })
        })
      })
    })
    after(items.length * 2.5 + 3, () => {
      for (const line of tallyReport()) log('[itemstest] dmg', line)
      log('[itemstest] done')
    })
  })
}
