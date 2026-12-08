#!/usr/bin/env bash
# Runs setup.sh in a terminal window: the launchers next to the mod folder
# (play.sh, ...) call this. Double-clicked from a file manager there is no
# terminal, so it opens one to show the progress, and waits for Enter at the
# end (as the Windows .cmd files pause).
here="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
if [ ! -t 1 ] && [ -z "${INVOKER_IN_TERMINAL:-}" ] && [ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]; then
  export INVOKER_IN_TERMINAL=1
  self="$here/launch.sh"
  for t in konsole gnome-terminal kgx ptyxis xfce4-terminal alacritty kitty foot wezterm x-terminal-emulator xterm; do
    command -v "$t" >/dev/null || continue
    case "$t" in
      gnome-terminal | kgx | ptyxis) exec "$t" -- "$self" "$@" ;;
      xfce4-terminal) exec "$t" -x "$self" "$@" ;;
      wezterm) exec "$t" start -- "$self" "$@" ;;
      kitty | foot) exec "$t" "$self" "$@" ;;
      *) exec "$t" -e "$self" "$@" ;;
    esac
  done
  # No terminal found: run anyway; the log has the output.
fi
"$here/setup.sh" "$@"
status=$?
if [ -n "${INVOKER_IN_TERMINAL:-}" ]; then
  echo
  read -r -p 'Press Enter to close this window. ' _
fi
exit $status
