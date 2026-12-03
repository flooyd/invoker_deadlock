// The mod's view: Deadlock's over-the-shoulder camera pulled back and raised,
// so the hero reads a little more like Dota's without becoming a top-down
// view. The view still looks along the aim (the crosshair and core/aim.ts
// work as before); only the camera's distance and height change, added to
// the game's own values ("relative"), so the game's zooms still apply.
//
// Two toggles bring it closer to Dota (2026-12-01, the user's request):
// `center` puts the hero in the middle of the screen instead of Deadlock's
// over-the-shoulder spot (horizontalOffset held at 0, absolute: a second
// playCamera in the same context, since `relative` is per call), and
// `narrow` takes `narrowBy` degrees off the field of view, which flattens
// the picture as Dota's distant camera does.
//
// The offset is a hold looped by playCamera under one context name. A hot
// reload loses the handle but not the client's queued camera operations, so
// each apply clears that context first.
import { curve, playCamera, type CameraMove, type Player } from 'modlock'

/** context names the view's camera operations, so a reload's apply can clear the last one. */
const context = 'dota-view'
/** holdSeconds is one loop of the hold: long, so the loop's restart is rare. */
const holdSeconds = 3600

export interface ViewOffset {
  /** distance is how much further back the camera sits than Deadlock's. */
  distance: number
  /** height is how much higher it sits. */
  height: number
  /** center puts the hero in the middle of the screen (/cam center). */
  center?: boolean
  /** narrow narrows the field of view by narrowBy degrees (/cam narrow). */
  narrow?: boolean
}

/** narrowBy is how many degrees /cam narrow takes off the field of view. */
export const narrowBy = 20

/** defaultView is the offset every hero starts with (/cam changes it). */
export const defaultView: ViewOffset = { distance: 140, height: 55 }

/** View keeps one player's camera offset on their hero, across deaths and hero switches. */
export class View {
  offset: ViewOffset = { ...defaultView }
  private moves: CameraMove[] = []
  /** forEntity is the pawn the offset was put on; a new pawn (respawn, /hero) gets it again. */
  private forEntity = -1
  private wasAlive = false

  constructor(private readonly player: Player) {}

  /** frame puts the offset on when the hero is new or back from the dead. */
  frame(entity: number, alive: boolean): void {
    const back = alive && !this.wasAlive
    this.wasAlive = alive
    if (!alive) return
    if (entity !== this.forEntity || back) this.apply(entity)
  }

  /** set changes the offset and puts it on at once. */
  set(offset: ViewOffset): void {
    this.offset = offset
    if (this.forEntity >= 0) this.apply(this.forEntity)
  }

  /** stop returns the game's own camera. */
  stop(): void {
    this.cancel()
    this.player.clearCamera(context)
    this.forEntity = -1
  }

  private cancel(): void {
    for (const m of this.moves) m.cancel()
    this.moves = []
  }

  private apply(entity: number): void {
    this.cancel()
    this.player.clearCamera(context)
    this.forEntity = entity
    const { distance, height, center, narrow } = this.offset
    const hold = (v: number) => curve.hold(v, holdSeconds)
    if (distance !== 0 || height !== 0 || narrow) {
      const relative = playCamera(this.player, {
        context,
        relative: true,
        loop: true,
        target: entity,
        tracks: {
          ...(distance !== 0 || height !== 0 ? { distance: hold(distance), verticalOffset: hold(height) } : {}),
          ...(narrow ? { fieldOfView: hold(-narrowBy) } : {}),
        },
      })
      if (relative) this.moves.push(relative)
    }
    if (center) {
      const centred = playCamera(this.player, { context, loop: true, target: entity, tracks: { horizontalOffset: hold(0) } })
      if (centred) this.moves.push(centred)
    }
  }
}
