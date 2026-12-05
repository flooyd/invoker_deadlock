// The director plays a clip for one player: it clears the set, stands the
// cast, takes the camera (Modlock's 6-DOF entity camera), hides the game's
// HUD, and walks the clip's beats frame by frame. /cinema off flies the
// camera back to the player's own view and puts everything back.
//
// The camera opens exactly where the player's view is (instant, at their
// camera position and angles), so the start is one unbroken move, and the
// way back ends there too before the game's camera takes over again.
//
// The cinema's own interface (letterbox bars, name cards, subtitles, the
// title) is drawn by overlay.tsx from the state kept here; main.ts shows it
// in place of the hero HUD while a take runs.
import { type Angles, type EntityCamera, emitSound, entityCamera, entityPosition, hideHud, log, type Player, type Vector } from 'modlock'
import { set } from 'modlock/console'

import { Puppet } from '../core/puppet'
import type { Beat, Clip, Cue, Scene, Stagehand } from './clip'
import { cinemaLines } from './lines.gen'
import { Framer, frameSpot, subjectSeen } from './framing'
import { anglesOf, blend, ease, type Pose, poseFrom } from './shot'
import { floorAt } from '../core/aim'
import { add, sub } from '../core/math'
import type { Stage } from './stage'

/** Hooks are what main.ts does around a take: clear its own set, freeze and hide the player's hero, and undo it. */
export interface Hooks {
  begin(player: Player): void
  end(player: Player): void
}

/** Overlay is what the cinema draws over the picture. */
export interface Overlay {
  readonly bars: boolean
  /** card and subtitle keep their text after they go (shown false), so they fade out with it. */
  readonly card?: { readonly text: string; readonly shown: boolean }
  readonly subtitle?: { readonly text: string; readonly shown: boolean }
  /** place 'top' draws the title across the top; glow alternates every few seconds there (a slow pulse). */
  readonly title: { readonly text: string; readonly subtitle?: string; readonly shown: boolean; readonly place?: 'top'; readonly glow?: boolean }
}

interface Take {
  readonly player: Player
  readonly clip: Clip
  readonly scene: Scene
  /** camera is reopened when the player's hero is replaced during the take (a hero showcase). */
  camera: EntityCamera
  /** pawn is the hero entity the camera was opened on. */
  pawn: number
  readonly puppets: Map<string, Puppet>
  readonly hooks: Hooks
  /** home is the player's own view when the take began: where it starts and ends. */
  home: Pose
  /** anchor is where the player's hero stood and faced when the take began. */
  readonly anchor: Anchor
  /** beats are the clip's, after the preroll beat. */
  readonly beats: readonly Beat[]
  beat: number
  beatStart: number
  /** from is the pose the current beat's move starts from. */
  from: Pose
  /** cues are the current beat's cues by time; fired counts those done. */
  cues: readonly Cue[]
  fired: number
  /** last is the pose shown; raw is the shot's own pose before the framer cleared its view (moves blend from it). */
  last: Pose
  raw?: Pose
  /** framer swings the camera off a shot whose subject something solid hides (framing.ts). */
  readonly framer: Framer
  fov: number
  card?: { text: string; until: number }
  subtitle?: { text: string; until: number }
  title: boolean
  /** titleText replaces the clip's title and subtitle (a title cue with text). */
  titleText?: { readonly text: string; readonly subtitle?: string }
  leaving?: { start: number; from: Pose }
  /** lift is how far clearOfFloor raises the eye now, and liftAt when it last did. */
  lift?: number
  liftAt?: number
  /** watch is the frame check of the beat playing (logged when it ends). */
  watch?: Watch
}

/** Watch counts, over a beat, how often each cast member was in the picture, and seen (nothing solid in the way). */
interface Watch {
  readonly beat: number
  next: number
  n: number
  pose: Pose
  readonly counts: Map<string, { inside: number; clear: number; at: Vector; spot?: { x: number; y: number } }>
}

/** Anchor is where the player's hero stood and faced when a take began. */
export interface Anchor {
  readonly position: Vector
  readonly facing: Angles
}

const takes = new Map<number, Take>()

/** cinemaAnchor is where player's hero stood when their take began (a new hero is put back there). */
export function cinemaAnchor(player: Player): Anchor | undefined {
  return takes.get(player.slot)?.anchor
}

/** filming reports whether a take is running for player (main.ts withholds the hero's keys). */
export function filming(player: Player): boolean {
  return takes.has(player.slot)
}

/**
 * startCinema plays clip for player. here films it where the player stands
 * instead of the clip's own stage. It returns why it couldn't, or undefined.
 */
export function startCinema(player: Player, clip: Clip, hooks: Hooks, now: number, here = false, wait?: number): string | undefined {
  const pawn = player.pawn()
  if (!pawn || pawn.health <= 0) return 'Cinema needs a living hero'
  const old = takes.get(player.slot)
  if (old) finish(old)
  const stage: Stage = here || clip.here
    ? { center: floorAt(pawn.position, 64, 400) ?? pawn.position, yaw: pawn.eyeAngles.yaw }
    : clip.stage()
  const marks = clip.marks(stage, clip.cast)
  const cast = new Map(clip.cast.map((c) => [c.id, c]))
  const scene: Scene = { stage, marks, cast }
  let home = poseFrom(pawn.cameraPosition ?? pawn.eyePosition, pawn.cameraAngles ?? pawn.eyeAngles)
  let anchor: Anchor = { position: pawn.position, facing: { pitch: pawn.eyeAngles.pitch, yaw: pawn.eyeAngles.yaw, roll: 0 } }
  // The hero the player becomes was stood in the open nearby: the player's hero waits there instead.
  const becomes = clip.becomes !== undefined ? marks.get(clip.becomes) : undefined
  if (becomes && Math.hypot(becomes.at.x - pawn.position.x, becomes.at.y - pawn.position.y) > 16) {
    const shift = sub(becomes.at, pawn.position)
    home = { ...home, eye: add(home.eye, shift), look: add(home.look, shift) }
    anchor = { ...anchor, position: becomes.at }
    player.teleport(add(becomes.at, { x: 0, y: 0, z: 8 }), anchor.facing)
    log('[cinema]', clip.id, `moved the hero ${Math.round(Math.hypot(shift.x, shift.y))} into the open`)
  }
  // A clip that cuts in opens the camera on its first shot; others start at the player's view.
  const [first, ...rest] = clip.beats
  const open = clip.preroll.move.path === 'cut' ? first.shot(scene, 0) : home
  const camera = entityCamera(player, { position: open.eye, facing: anglesOf(open), fov: open.fov, instant: true })
  if (!camera) return 'The cinema camera could not open'
  hooks.begin(player)
  hideHud(player, ['all'])
  transmitAll(true)
  const puppets = new Map<string, Puppet>()
  for (const c of clip.cast) {
    const m = marks.get(c.id)
    const p = m && Puppet.stand(c.look, m.at, { pitch: 0, yaw: m.yaw, roll: 0 })
    if (p) puppets.set(c.id, p)
    else log('[cinema]', c.name, 'did not spawn')
  }
  // The preroll flies to the first shot and waits there; the first beat then starts in place.
  const preroll: Beat = {
    label: 'preroll',
    shot: (s) => first.shot(s, 0),
    move: clip.preroll.move,
    hold: wait ?? clip.preroll.hold,
  }
  const beats = [preroll, { ...first, move: { seconds: 0, path: 'cut' as const } }, ...rest]
  const take: Take = {
    player,
    beats,
    clip,
    scene,
    camera,
    pawn: pawn.entity,
    puppets,
    hooks,
    home,
    anchor,
    beat: 0,
    beatStart: now,
    from: open,
    cues: sorted(beats[0]),
    fired: 0,
    last: open,
    framer: new Framer(),
    fov: open.fov,
    title: false,
  }
  takes.set(player.slot, take)
  const c = stage.center
  log('[cinema]', clip.id, `on stage (${Math.round(c.x)}, ${Math.round(c.y)}, ${Math.round(c.z)}) yaw ${Math.round(stage.yaw)}, ${puppets.size} of ${clip.cast.length} cast`)
  log('[cinema] marks:', [...marks].map(([id, m]) => `${id} (${Math.round(m.at.x)}, ${Math.round(m.at.y)}, ${Math.round(m.at.z)})`).join(' '))
  return undefined
}

/** stopCinema flies the camera home and ends the take (at once when smooth is false). */
export function stopCinema(player: Player, now: number, smooth = true): boolean {
  const take = takes.get(player.slot)
  if (!take) return false
  if (!smooth) {
    finish(take)
    return true
  }
  beginLeaving(take, now)
  return true
}

/**
 * beginLeaving starts the flight home. Home is the player's view when the
 * take began, moved with the hero if it now stands elsewhere (a new hero put
 * back on the anchor lands on its floor, not exactly where the old one stood).
 */
function beginLeaving(take: Take, now: number): void {
  if (take.leaving) return
  take.leaving = { start: now, from: take.last }
  take.title = false
  if (take.card) take.card.until = 0
  if (take.subtitle) take.subtitle.until = 0
  const pawn = take.player.pawn()
  if (pawn && pawn.health > 0) {
    const shift = sub(pawn.position, take.anchor.position)
    take.home = { ...take.home, eye: add(take.home.eye, shift), look: add(take.home.look, shift) }
  }
}

/** clearance keeps the eye this far above the floor under it. */
const clearance = 28

/**
 * clearOfFloor lifts the eye out of the floor. The mid bridge arches up
 * toward its middle, so a low shot looking uphill at a hero, or a straight
 * move from one end to the other, put the camera under the deck and hid the
 * scene. The floor is looked for from just above whichever is higher, the
 * eye or what it looks at, so a ceiling overhead isn't taken for a floor.
 * The lift comes at once and eases off slowly, so the camera doesn't bob.
 */
function clearOfFloor(take: Take, pose: Pose, now: number): Pose {
  const top = Math.max(pose.eye.z, pose.look.z) + 100
  const floor = floorAt({ ...pose.eye, z: top }, 0, top - pose.eye.z + clearance)
  const need = floor ? Math.max(0, floor.z + clearance - pose.eye.z) : 0
  const dt = Math.max(0, now - (take.liftAt ?? now))
  take.liftAt = now
  const was = take.lift ?? 0
  take.lift = need >= was ? need : Math.max(need, was - 160 * dt)
  return take.lift > 0.5 ? { ...pose, eye: { ...pose.eye, z: pose.eye.z + take.lift } } : pose
}

/** cinemaFrame moves player's camera and fires the clip's cues (main.ts calls it every frame). */
export function cinemaFrame(player: Player, now: number): void {
  const take = takes.get(player.slot)
  if (!take) return
  reopenOnNewHero(take)
  const shot = take.leaving ? leave(take, now) : play(take, now)
  if (!shot) return
  let framed = shot
  if (take.leaving) take.framer.reset()
  else {
    // A jump in the shot's own pose is a cut: its view is cleared at once, not eased.
    const cut = !take.raw || Math.hypot(shot.eye.x - take.raw.eye.x, shot.eye.y - take.raw.eye.y, shot.eye.z - take.raw.eye.z) > 150
    take.raw = shot
    const was = take.framer.fixed
    framed = take.framer.frame(shot, now, cut)
    if (take.framer.fixed !== was) log('[cinema]', take.clip.id, take.framer.fixed ? 'view blocked: camera moved round it' : 'view clear again', `(beat ${take.beats[take.beat]?.label})`)
  }
  const pose = clearOfFloor(take, framed, now)
  take.last = pose
  if (!take.leaving) frameCheck(take, pose, now)
  else if (take.watch) logWatch(take, take.watch)
  take.clip.frame?.(stagehand(take, now))
  take.camera.move(pose.eye, anglesOf(pose))
  if (Math.abs(pose.fov - take.fov) > 0.2) {
    take.fov = pose.fov
    take.camera.setFov(pose.fov)
  }
}

const r0 = (n: number): number => Math.round(n)
const at3 = (v: Vector): string => `(${r0(v.x)}, ${r0(v.y)}, ${r0(v.z)})`

/** frameCheck samples, four times a second, which cast members the picture shows (the log's frame line at each beat's end). */
function frameCheck(take: Take, pose: Pose, now: number): void {
  if (take.watch && take.watch.beat !== take.beat) logWatch(take, take.watch)
  const w = (take.watch ??= { beat: take.beat, next: now, n: 0, pose, counts: new Map() })
  if (now < w.next) return
  w.next = now + 0.25
  w.n++
  w.pose = pose
  for (const [id, p] of take.puppets) {
    const feet = p.entity !== undefined ? entityPosition(p.entity)?.position : undefined
    if (!feet) continue
    const body = { ...feet, z: feet.z + (take.scene.cast.get(id)?.height ?? 60) * 0.7 }
    const k = w.counts.get(id) ?? { inside: 0, clear: 0, at: feet }
    k.at = feet
    k.spot = frameSpot(pose, body)
    if (k.spot && Math.abs(k.spot.x) <= 1 && Math.abs(k.spot.y) <= 1) {
      k.inside++
      if (subjectSeen(pose.eye, body)) k.clear++
    }
    w.counts.set(id, k)
  }
}

/** logWatch logs a beat's frame check: the camera, then each cast member's share of samples in frame (and seen), where it stood and where it was in the picture last. */
function logWatch(take: Take, w: Watch): void {
  take.watch = undefined
  if (w.n === 0) return
  const who = [...w.counts].map(([id, k]) => `${id} ${k.inside}/${w.n}${k.clear < k.inside ? ` (${k.inside - k.clear} hidden)` : ''} ${at3(k.at)}${k.spot ? ` [${k.spot.x.toFixed(1)} ${k.spot.y.toFixed(1)}]` : ' [behind]'}`)
  log('[cinema] frame', take.beats[w.beat]?.label, `eye ${at3(w.pose.eye)} look ${at3(w.pose.look)} fov ${r0(w.pose.fov)}${take.framer.fixed ? ' (framer moved it)' : ''}:`, who.join('; '))
}

/** cinemaOverlay is what to draw over the picture for player, or undefined when no take runs. */
export function cinemaOverlay(player: Player, now: number): Overlay | undefined {
  const take = takes.get(player.slot)
  if (!take) return undefined
  return {
    bars: !take.leaving,
    card: take.card && { text: take.card.text, shown: now < take.card.until },
    subtitle: take.subtitle && { text: take.subtitle.text, shown: now < take.subtitle.until },
    title: {
      text: take.titleText?.text ?? take.clip.title,
      subtitle: take.titleText ? take.titleText.subtitle : take.clip.subtitle,
      shown: take.title,
      place: take.clip.titlePlace,
      glow: Math.floor(now / 3.2) % 2 === 0,
    },
  }
}

/** endAllTakes drops every take at once (the mod is going away). */
export function endAllTakes(): void {
  for (const take of [...takes.values()]) finish(take)
}

/**
 * reopenOnNewHero keeps the picture when the player's hero is replaced during
 * a take (a showcase changes the stock hero, and the game spawns a new pawn):
 * the camera belongs to the old pawn, so a new one opens at the same pose.
 */
function reopenOnNewHero(take: Take): void {
  const pawn = take.player.pawn()
  if (!pawn || pawn.health <= 0 || pawn.entity === take.pawn) return
  take.pawn = pawn.entity
  take.camera.stop()
  const camera = entityCamera(take.player, { position: take.last.eye, facing: anglesOf(take.last), fov: take.fov, instant: true })
  if (camera) take.camera = camera
  log('[cinema] new hero pawn:', camera ? 'camera reopened' : 'camera did not reopen')
}

function sorted(beat: Beat | undefined): readonly Cue[] {
  return [...(beat?.cues ?? [])].sort((a, b) => a.at - b.at)
}

function play(take: Take, now: number): Pose {
  const { clip, scene, beats } = take
  let beat = beats[take.beat]
  let u = now - take.beatStart
  // On to the next beat once this one's hold is over (the last one holds).
  while (u >= beat.move.seconds + beat.hold && take.beat < beats.length - 1) {
    take.from = take.raw ?? take.last
    take.beat++
    take.beatStart = now
    take.cues = sorted(beats[take.beat])
    take.fired = 0
    beat = beats[take.beat]
    u = 0
    log('[cinema]', clip.id, 'beat', take.beat, beat.label)
  }
  while (take.fired < take.cues.length && u >= beat.move.seconds + take.cues[take.fired].at) {
    cue(take, take.cues[take.fired], now)
    take.fired++
  }
  // A clip that ends itself flies home once its last hold is over.
  if (clip.ends && take.beat === beats.length - 1 && u >= beat.move.seconds + beat.hold) beginLeaving(take, now)
  const { seconds, path = 'orbit', ease: how } = beat.move
  if (u < seconds) return blend(take.from, beat.shot(scene, 0), ease(u / seconds, how), path, scene.stage.center)
  return beat.shot(scene, u - seconds)
}

function leave(take: Take, now: number): Pose | undefined {
  const { seconds, path = 'line', ease: how } = take.clip.leave
  const k = (now - take.leaving!.start) / seconds
  if (k >= 1) {
    finish(take)
    return undefined
  }
  return blend(take.leaving!.from, take.home, ease(k, how), path, take.scene.stage.center)
}

function cue(take: Take, c: Cue, now: number): void {
  if ('say' in c) {
    const line = cinemaLines[c.say]
    const pawn = take.player.pawn()
    if (pawn) emitSound(pawn.entity, line.event)
    take.subtitle = { text: line.text, until: now + line.seconds + 0.4 }
    if (c.who && c.gesture) take.puppets.get(c.who)?.play(c.gesture, line.seconds, now)
  } else if ('voice' in c) {
    // From the hero's own model: the camera is close, and the line is the hero's.
    const from = take.puppets.get(c.who)?.entity ?? take.player.pawn()?.entity
    if (from !== undefined) emitSound(from, c.voice.event)
    take.subtitle = { text: c.voice.text, until: now + c.voice.seconds + 0.4 }
  } else if ('card' in c) {
    take.card = { text: take.scene.cast.get(c.card)?.name ?? c.card, until: now + c.seconds }
  } else if ('title' in c) {
    take.title = c.title
    if (c.text !== undefined) take.titleText = { text: c.text, subtitle: c.subtitle }
  } else if ('act' in c) {
    c.act(stagehand(take, now))
  } else {
    take.puppets.get(c.who)?.play(c.gesture, 2, now)
  }
}

/**
 * transmitAll sends the client every entity during a take. The server sends
 * only what is near the player's hero, not near the camera, so a cast filmed
 * far from the hero (the hero still in the base, the stage at mid) never
 * reached the client: the first /cinema after a spawn in the base showed an
 * empty bridge (2026-12-01).
 */
function transmitAll(on: boolean): void {
  if (!set('sv_force_transmit_ents', on)) log('[cinema] sv_force_transmit_ents refused')
}

/** stagehand is what a clip's own code gets this frame. */
function stagehand(take: Take, now: number): Stagehand {
  return {
    scene: take.scene,
    puppets: take.puppets,
    now,
    voice(line, from) {
      const at = from ?? take.player.pawn()?.entity
      if (at !== undefined) emitSound(at, line.event)
      take.subtitle = { text: line.text, until: now + line.seconds + 0.4 }
    },
  }
}

function finish(take: Take): void {
  takes.delete(take.player.slot)
  try {
    take.clip.end?.()
  } catch (e) {
    log('[cinema]', take.clip.id, 'end failed:', String(e))
  }
  take.camera.stop()
  for (const p of take.puppets.values()) p.remove()
  hideHud(take.player, [])
  take.hooks.end(take.player)
  if (takes.size === 0) transmitAll(false)
  log('[cinema]', take.clip.id, 'ended')
}
