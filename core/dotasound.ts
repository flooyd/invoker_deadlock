// Dota's own sounds, imported by scripts/dotasounds.mjs into the mod's local
// addon (NOTES.md, "Dota sounds"). dotaSound picks the Dota event when it
// compiled and a Deadlock stand-in otherwise:
//
//   const cast = dotaSound('Hero_Invoker.SunStrike.Charge', 'Gigawatt.StormCloud.Bolt.Cast', 'ult')
//   sound(entity, cast)
//
// `node scripts/dotasounds.mjs` imports every dotaSound name in the code, and
// `--find <hero>` lists a hero's events. Write the call with literal strings:
// the script reads them from the source. An empty fallback plays nothing.
import { emitSound, stopSound, type WorldObject } from 'modlock'

import { addTicker } from './effects'
import { compiledSounds } from './sounds.gen'

/**
 * dotaSound is name when the Dota event compiled, else fallback. kind 'ult'
 * makes it carry further (the script builds it on Deadlock's ultimate base).
 */
export function dotaSound(name: string, fallback: string, _kind?: 'ult'): string {
  return compiledSounds.has(name) ? name : fallback
}

/**
 * loopSound plays a sound on an entity and returns what stops it: for sounds
 * that run as long as something lasts (a rolling meteor, a tornado). Stopping
 * twice is fine.
 */
export function loopSound(on: number | WorldObject | undefined, name: string): () => void {
  const entity = typeof on === 'number' ? on : on?.entity()
  if (entity === undefined || entity === 0 || name === '') return () => {}
  let id = emitSound(entity, name)
  return () => {
    if (id !== undefined) stopSound(id)
    id = undefined
  }
}

/**
 * repeatSound plays a Dota loop again every `every` seconds (about its
 * length) until stopped. The converted MP3s lose Dota's loop points and play
 * once (NOTES.md, "Loops don't loop"), so a 1.2 s loop under a 5 s spin went
 * quiet after a second. Stopping cuts the playing copy. Stopping twice is fine.
 */
export function repeatSound(on: number | WorldObject | undefined, name: string, every: number): () => void {
  if (name === '' || every <= 0) return () => {}
  let stop = loopSound(on, name)
  let live = true
  let next = 0
  let clock = 0
  addTicker((_now, dt) => {
    if (!live) return false
    clock += dt
    if (next === 0) next = every
    if (clock >= next) {
      next += every
      stop = loopSound(on, name)
    }
    return true
  })
  return () => {
    live = false
    stop()
  }
}
