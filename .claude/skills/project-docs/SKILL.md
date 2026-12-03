---
name: project-docs
description: Decide where something learned belongs — a skill, NOTES.md, CLAUDE.md, ADDING_A_HERO.md or memory — and keep them current at the end of a task. Use when finishing any task that taught something, changed how a workflow goes, added a command, file or subsystem, or when a skill turned out wrong or stale.
---

# Keeping the project's knowledge current

Each place has one job. Put a thing where the next session will find it at
the moment it needs it.

| Place | Loaded | Holds | Write it as |
|---|---|---|---|
| `CLAUDE.md` | every session, always | the rules, the map of the code, the skill list | short; a new subsystem is one map row |
| a skill (`.claude/skills/<name>/SKILL.md`) | when a task matches its `description` | **how to do a kind of task here**: steps, the API to use, checks, the pitfalls that bite during that task | a procedure; link NOTES sections for history |
| `NOTES.md` | when read | **what was learned and why**: facts about the engine and Dota's files, each hero's design, breakages and their causes, dated | a log; newest facts in their topic's section, breakages last |
| `ADDING_A_HERO.md` | when read | the hero guide and the per-spell shape table | a row per new spell |
| memory (`invoker-deadlock.md`) | across projects | where things stand: what was asked, what's done, what's unverified in game | a few dated lines |

So: a fact you'd look up goes in NOTES; a step you'd forget while doing the
task goes in the skill for that task (and may point to NOTES). If the same
pitfall would bite again during a workflow, it belongs in that workflow's
skill even if NOTES also tells the story.

## At the end of a task

1. **Skills first.** Did the task follow a skill? Fix anything it got wrong,
   add the new building block, command or file it should have named, and
   the pitfall you hit. A skill that names a function, file or command must
   match the code: check with grep before writing it.
2. **A new kind of task** (a subsystem, a workflow done twice) gets a new
   skill. Its `description` says what it does and "Use when ...", with the
   words the user would say. Add it to the list in `CLAUDE.md`. Up to 30
   skills are fine (the user allowed that).
3. **NOTES.md**: the facts and breakages, under their topic, dated.
4. **CLAUDE.md map** if files or subsystems were added.
5. **Memory**: a dated line on what was done and what the user still has to
   see in game.

Write plainly, in the house style of the existing docs: short sentences,
the reason after the rule, no hedging, exact names in backticks.
