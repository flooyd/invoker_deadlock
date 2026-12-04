// The contract every hero in this mod follows. main.ts knows only this file:
// adding a hero means adding a folder under heroes/ with a HeroDefinition and
// listing it in heroes/index.ts. See ADDING_A_HERO.md.
import type { Child, DamageEvent, DamagedEvent, Pawn, Player } from 'modlock'

import type { Aim } from '../core/aim'
import type { Look, LookOptions } from '../core/look'

/** HeroDefinition describes a hero once; create makes one per player. */
export interface HeroDefinition {
  /** id is the hero's key, as /hero <id> picks it. */
  readonly id: string
  /** name is what players read. */
  readonly name: string
  /** keys is a one-line key guide for the join banner and /help ("1 Sprout · 2 Teleportation ..."). */
  readonly keys?: string
  /**
   * baseHero is the stock Deadlock hero the player actually plays (movement,
   * gun, hitboxes); its abilities are taken over by `buttons`.
   */
  readonly baseHero: string
  /** buttons are the inputs the hero uses: watched for presses and withheld from the stock hero. */
  readonly buttons: bigint
  /** watch are more inputs to hear without withholding them (the hero may withhold them per player). */
  readonly watch?: bigint
  /** heroes are stock heroes whose particles/sounds the spells borrow, for precache. */
  readonly precacheHeroes: readonly string[]
  /** look replaces the stock hero's model; absent keeps the stock model. */
  readonly look?: LookOptions
  /** create makes the hero's state for one player. */
  create(player: Player, look: Look | undefined): HeroInstance
  /** ai is how an AI plays the hero (bots/): its spells and attack range. */
  readonly ai?: AiKit
}

/** AiSpell is one spell an AI hero casts: by pressing its key, or by a /<hero> command (Invoker's combos). */
export interface AiSpell {
  readonly id: string
  readonly press?: bigint
  readonly command?: string
  /** cooldown paces the AI even while /cooldowns is off. */
  readonly cooldown: number
  /** ultimate: held back at the start of a fight. */
  readonly ultimate?: boolean
}

/** AiKit is what an AI needs to play a hero. */
export interface AiKit {
  readonly spells: readonly AiSpell[]
  /** melee heroes walk up to their target; the others keep about range away. */
  readonly melee: boolean
  readonly range: number
}

/** HeroContext is what a hero gets each call. */
export interface HeroContext {
  readonly player: Player
  /** pawn is the player's living hero this frame. */
  readonly pawn: Pawn
  readonly now: number
  /** aim traces the crosshair up to range, ignoring the player's own hero and model. */
  aim(range: number): Aim
}

/** HeroInstance is one player's hero. */
export interface HeroInstance {
  /** spawned runs each time the player's hero enters play. */
  spawned(ctx: HeroContext): void
  /** input runs with the hero's watched buttons as pressed/released bits. */
  input(ctx: HeroContext, pressed: bigint, released: bigint): void
  /** frame runs every server frame while the hero lives; keep it cheap. */
  frame(ctx: HeroContext): void
  /** downed runs every server frame while the hero is dead (hide what follows the body). */
  downed?(now: number): void
  /** hud returns the hero's interface for this frame (show() sends only diffs). */
  hud(player: Player, pawn: Pawn | undefined, now: number): Child
  /** outgoing may change a hit the hero deals with its gun or melee, returning the new amount. */
  outgoing?(hit: DamageEvent, ctx: HeroContext): number | undefined
  /** incoming may change a hit the hero takes (shields, invulnerability), returning the new amount. */
  incoming?(hit: DamageEvent, ctx: HeroContext): number | undefined
  /** damaged sees every hit the game applied (procs such as Cold Snap). */
  damaged?(hit: DamagedEvent, now: number): void
  /** command handles /<hero id> <args> for hero-specific debug commands. */
  command?(ctx: HeroContext, args: string): string | undefined
  /** dispose cleans up when the player leaves or changes hero. */
  /** refreshHud hides the stock HUD this hero replaces again (after the cinema showed it all). */
  refreshHud?(): void
  dispose(): void
}
