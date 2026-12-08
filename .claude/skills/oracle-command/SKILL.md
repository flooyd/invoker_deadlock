---
name: oracle-command
description: Working alongside other Claude Code sessions through Oracle Command (~/OracleCommand, the `oracle` CLI and its dashboard at http://127.0.0.1:7777). Use when the session start says this session is an agent on the Oracle Command board, when ORACLE_AGENT is set, when an edit is refused because another agent holds the file, when a message or prompt from `commander` or `board` arrives, or when you orchestrate a mission (splitting work on this mod among workers).
---

# Oracle Command in this project

Oracle Command (`~/OracleCommand`, its README) is the user's command center for
several Claude Code sessions at once. It runs in two ways:

- **Interactive sessions** report through hooks:
  - The hooks are installed with `oracle install C:\Users\LordR\invoker-deadlock`.
  - They live in `.claude/settings.local.json`, which git ignores.
- **Headless workers** run `claude -p`:
  - The board starts them, for missions or from **Summon worker**.

When the board isn't running, nothing happens: the hooks give up in
milliseconds.

## Am I on the board?

You are on the board if any of these holds:
- The session start said `[Oracle Command] This session is agent <name>`.
- `ORACLE_AGENT` is set (workers).
- `oracle agents` lists you.

Run every `oracle` command as yourself: `--as <name>` (workers can leave it
out).

```
oracle agents                       who's here and what each is changing
oracle check <path>                 safe to edit? who holds it, who changed it lately
oracle claim <path|folder> --note "why"   hold it (a folder holds everything in it)
oracle release <path> | --all
oracle status "what I'm doing"      the line under your name on the dashboard
oracle inbox                        messages for you (from the user or the board)
oracle note set <key> <value>       shared memory (oracle notes to read it)
oracle label <agent> --title t --summary s   dashboard labels (the orchestrator's job)
```

What comes to you without asking:
- Your edits hold their file automatically.
- An edit to a file another live agent holds is refused. The reason names the
  agent. Work on something else or tell the user; never work around the
  refusal (a Bash `sed` on the file is still a collision).
- Messages arrive at your next step. A prompt that comes in while you're
  finishing keeps you going.

Who sends what:
- `commander` is the user at the dashboard. Treat its prompts like the
  user's own.
- `board` is Oracle Command itself, for example a worker's finished report.
- Agents don't message each other or start workers: the board refuses both,
  to save the user's usage. Only a mission's orchestrator starts and prompts
  its own workers.

## What collides in this mod

These are shared. Hold them for the whole change, keep the change short, and
release them:

| Shared | Why |
|---|---|
| `main.ts` | commands, lifecycle, `/help`: every feature touches it |
| `heroes/index.ts` | the hero registry; `new-hero.mjs` (via `build.mjs`) rewrites it |
| `core/models.gen.ts` | `scripts/catalog.mjs` regenerates it on every `build.mjs` |
| `core/particles.gen.ts`, `core/sounds.gen.ts`, `hud/icons.gen.ts`, `cinema/lines.gen.ts`, `core/voice.gen.ts` | their scripts rewrite them whole |
| `cinema/moves.ts`, `cinema/showcase.ts` (`faceHeights`), `world/lineup.ts` | one entry per hero, same file |
| `NOTES.md`, `ADDING_A_HERO.md`, `CLAUDE.md`, skills | docs everyone adds to |

Before running a generator, claim its output, for example
`oracle claim core/particles.gen.ts --note "particles.mjs --code"`. The script
rewrites the whole file, so two at once lose one agent's entries.

Some resources aren't files. Hold them under a name starting with `@`:
- `@modlock-dev`: one headless `modlock dev` at a time (the self-test, the
  cinematest, the rematch tests). Two servers fight over the port.
- `@mount`: `scripts/mount.mjs` and `build.mjs` without `--no-mount`. Never
  mount while the user plays (`live-session`).
- `@git`: commits and pushes. Only when the user asked, and one agent at a
  time.

## Splitting a mission (orchestrator)

For "add X, Y and Z heroes":

1. **One worker builds every model first, one after another:**
   `node assets/build.mjs x --no-mount`, then y, then z.
   - Each build rewrites `core/models.gen.ts` and `heroes/index.ts`, so
     parallel builds clobber each other.
   - Mount once at the end, and only if the user isn't playing.
2. **Then one worker per hero:** `polish-hero` on `heroes/<hero>/`. Each one:
   - holds its own folder (`oracle claim heroes/<hero>`);
   - leaves the shared rows above to the end;
   - writes the hero's `NOTES.md` section and its lineup, cinema kit and
     face height into its final report, instead of editing those files.
3. **You, or one last worker, do the shared rows:**
   - lineup, `moves.ts`, `faceHeights`, the NOTES sections;
   - one generator run each: `particles.mjs --code`, `dotasounds.mjs`,
     `icons.mjs`, `voice.mjs`;
   - `modlock build`;
   - holding `@modlock-dev`, the self-test and the cinematest.
4. The user's own rules still hold:
   - Don't commit unless asked.
   - Valve's files never leave the machine.
   - New models need a `./play.sh` restart: say so in the report.

Keep the dashboard labels current (`oracle label`): the title is each worker's
hero and step, the summary its latest result.
