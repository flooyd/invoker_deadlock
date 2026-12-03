// Which models the running world loaded, so the mod never draws one it didn't.
//
// precache() takes effect only when a world loads: the call at a fresh start
// readies the first world, and a call from a hot reload readies only the
// world after the next map change. Drawing a model the world didn't load
// ("nonresident") makes the server assert on every network update; the
// player's queue overflows and their game drops (2026-11-28: a hero scaffold
// that hot-reloaded into a live game did this). So the mod remembers what the
// current world loaded, across reloads through handoff(), and a model added
// by a later reload waits for the next map (or a restart).
import { handedOff, handoff, log } from 'modlock'

interface State {
  /** loaded are the models the current world was precached with. */
  loaded: string[]
  /** next are the models the latest precache() call named, for the next world. */
  next: string[]
}

let state: State | undefined
let loaded = new Set<string>()
/** reloadWorld is set when a reload starts into a world that's already up: its first onWorld is that same world. */
let reloadWorld = false
const warned = new Set<string>()

/**
 * precachedModels records the models a precache() call names. Call it in
 * onStart with the same list.
 */
export function precachedModels(models: readonly string[]): void {
  const next = [...new Set(models.filter((m) => m.endsWith('.vmdl')))]
  let previous: State | undefined
  try {
    const text = handedOff()
    if (text) previous = JSON.parse(text) as State
  } catch {
    previous = undefined
  }
  reloadWorld = previous !== undefined
  // A fresh start: the first world loads with this list. A reload: the world
  // that's up keeps what it loaded.
  state = { loaded: previous?.loaded ?? next, next }
  loaded = new Set(state.loaded)
  save()
  const waiting = next.filter((m) => !loaded.has(m))
  if (waiting.length) log('[resident] models that wait for the next map or a restart:', waiting.join(', '))
}

/** worldLoaded moves to the latest precache list when a new world loads. Call it in onWorld. */
export function worldLoaded(): void {
  if (!state) return
  if (reloadWorld) {
    reloadWorld = false
    return
  }
  state.loaded = state.next
  loaded = new Set(state.loaded)
  save()
}

/**
 * resident reports whether the world loaded model. With no record (no
 * precachedModels call yet) it trusts the caller.
 */
export function resident(model: string): boolean {
  if (!state || !model.endsWith('.vmdl') || loaded.has(model)) return true
  if (!warned.has(model)) {
    warned.add(model)
    log(`[resident] ${model} isn't loaded in this world (added by a reload): restart modlock dev (.\\play.ps1) to use it`)
  }
  return false
}

function save(): void {
  if (state) handoff(JSON.stringify(state))
}
