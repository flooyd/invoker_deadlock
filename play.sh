#!/usr/bin/env bash
# Play (Linux): copies the compiled models into Deadlock, then starts the game
# with a local server running the mod. Saving a .ts file reloads it.
#
#   ./play.sh             play
#   ./play.sh --server    server only; join from Deadlock's console: connect 127.0.0.1:27067
#   ./play.sh --unmount   take the models out of Deadlock again (do this before normal matches)
#   ./play.sh --rebuild   build everything again first (after a Deadlock or Dota update)
# The first run builds everything (node assets/build.mjs --all) before playing.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
modlock="${MODLOCK:-$(command -v modlock || echo "$HOME/.local/bin/modlock")}"

case "${1:-}" in
  --unmount|-Unmount) exec node scripts/mount.mjs unmount ;;
esac

# The first time, build everything: every hero's model, effects, icons, voice
# lines and sounds, then the mod (an hour or more; later starts skip it).
# ./play.sh --rebuild does it again, after a game update.
if [ ! -f .cache/built-all.json ] || [ "${1:-}" = --rebuild ]; then
  echo '==> Building everything from your Dota 2 files (the first time takes an hour or more)'
  node assets/build.mjs --all --no-mount
fi

# Copy the compiled models in on every start (a second or two), so heroes
# built with assets/build.mjs --no-mount while the game was open land too.
if ! node scripts/mount.mjs mount; then
  echo 'mount failed: is Deadlock still open? (or run node assets/build.mjs first)' >&2
  exit 1
fi

case "${1:-}" in
  --server|-Server) exec "$modlock" dev --no-game ;;
  *) exec "$modlock" dev ;;
esac
