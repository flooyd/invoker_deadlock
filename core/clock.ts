// Game-clock time for the whole mod. main.ts sets it from frame.timeSeconds
// at the top of every frame; everything else reads now(). Never count frames:
// the server's frame rate is not the tick rate, and timers built on the game
// clock stay correct across pauses and hitches.

let current = 0
let previous = 0

/** tickClock records the game clock of the frame that is starting. */
export function tickClock(seconds: number): void {
  previous = current === 0 ? seconds : current
  current = seconds
}

/** now is the game clock of the current frame, in seconds. */
export function now(): number {
  return current
}

/** dt is the game time since the previous frame, capped so a hitch can't teleport things. */
export function dt(): number {
  return Math.min(Math.max(current - previous, 0), 0.1)
}
