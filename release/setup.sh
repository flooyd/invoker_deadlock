#!/usr/bin/env bash
# Invoker in Deadlock (Linux): installs what the mod needs, builds the Dota
# heroes from this PC's own Dota 2 install, and starts Deadlock with the mod.
# The Linux twin of setup.ps1.
#
# The release ships only the mod's code and tools. Valve's models, effects,
# icons and voice lines are made here, from the player's own copy of Dota 2,
# and never leave this PC. The .sh files next to the mod folder run this:
#
#   play.sh                     install (first time), then play
#   host-for-friends.sh         the same, and print a join code for friends
#   join-a-friend.sh [CODE]     the same, then join a friend's join code
#   remove-from-deadlock.sh     take the mod's files out of Deadlock again
#
#   mod/release/setup.sh rebuild   build the heroes again (after a game update)
#   mod/release/setup.sh build     build only, don't start the game
#
# Deadlock is a Windows game; on Linux Steam runs it with Proton, and so do
# modlock (the mod's server) and Valve's compiler here.
#
# Everything it does is logged to mod/.setup/setup.log.
set -euo pipefail

mode="${1:-play}"
code="${2:-}"
case "$mode" in play | host | join | unmount | rebuild | build) ;; *)
  echo "usage: setup.sh [play|host|join [CODE]|unmount|rebuild|build]" >&2
  exit 2
  ;;
esac

here="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
mod="$(dirname "$here")"
state="$mod/.setup"
mkdir -p "$state"
exec > >(tee -a "$state/setup.log") 2>&1
echo "---- $(date -Is) setup.sh $mode"

# release.json: version, modlock version, hero count, model folders.
json() { python3 -c 'import json,sys; v=json.load(open(sys.argv[1]))[sys.argv[2]]; print(" ".join(v) if isinstance(v,list) else v)' "$here/release.json" "$1"; }

if [ -t 1 ] || [ -t 2 ]; then cyan=$'\e[36m' yellow=$'\e[33m' red=$'\e[31m' green=$'\e[32m' plain=$'\e[0m'; else cyan='' yellow='' red='' green='' plain=''; fi
say() { printf '\n%s==> %s%s\n' "$cyan" "$1" "$plain"; }
note() { printf '    %s\n' "$1"; }
stop_setup() {
  printf '\n%s%s%s\n' "$yellow" "$1" "$plain"
  exit 2
}
trap 'rc=$?; if [ $rc -ne 0 ] && [ $rc -ne 2 ]; then printf "\n%sSetup stopped (exit code %s).%s\nThe full log is %s; send it to whoever gave you the mod.\n" "$red" "$rc" "$plain" "$state/setup.log"; fi' EXIT

open_url() { (xdg-open "$1" || steam "$1") >/dev/null 2>&1 & }

# Which package manager installs what's missing, for the messages.
install_hint() {
  if command -v pacman >/dev/null; then echo "sudo pacman -S --needed $*"
  elif command -v apt-get >/dev/null; then echo "sudo apt install $*"
  elif command -v dnf >/dev/null; then echo "sudo dnf install $*"
  elif command -v zypper >/dev/null; then echo "sudo zypper install $*"
  else echo "install with your package manager: $*"; fi
}

# --- Steam: where Deadlock and Dota 2 are installed ---------------------------

steam_libraries() {
  local root
  for root in "$HOME/.local/share/Steam" "$HOME/.steam/steam" "$HOME/.steam/root" \
    "$HOME/.var/app/com.valvesoftware.Steam/.local/share/Steam" "$HOME/snap/steam/common/.local/share/Steam"; do
    [ -d "$root/steamapps" ] || continue
    echo "$root"
    [ -f "$root/steamapps/libraryfolders.vdf" ] && sed -n 's/^[[:space:]]*"path"[[:space:]]*"\(.*\)"[[:space:]]*$/\1/p' "$root/steamapps/libraryfolders.vdf"
  done | while read -r l; do readlink -f "$l" 2>/dev/null || echo "$l"; done | awk '!seen[$0]++'
}

# find_app <id>: prints "<dir> <installed 0|1>" for a Steam app, or nothing.
find_app() {
  local library acf dir flags
  while read -r library; do
    acf="$library/steamapps/appmanifest_$1.acf"
    [ -f "$acf" ] || continue
    dir="$(sed -n 's/^[[:space:]]*"installdir"[[:space:]]*"\(.*\)"[[:space:]]*$/\1/p' "$acf" | head -1)"
    flags="$(sed -n 's/^[[:space:]]*"StateFlags"[[:space:]]*"\([0-9]*\)".*/\1/p' "$acf" | head -1)"
    printf '%s\t%s\n' "$library/steamapps/common/$dir" "$(((${flags:-0} & 4) != 0))"
    return
  done < <(steam_libraries)
}

find_games() {
  say 'Looking for Deadlock and Dota 2 in Steam'
  local deadlock dota deadlock_dir dota_dir dota_ok
  deadlock="$(find_app 1422450)"
  deadlock_dir="${deadlock%%$'\t'*}"
  if [ -z "$deadlock" ] || [ ! -f "$deadlock_dir/game/citadel/pak01_dir.vpk" ]; then
    open_url steam://install/1422450
    stop_setup 'Deadlock is not installed. Steam is opening its install page; run this again once it has downloaded.'
  fi
  dota="$(find_app 570)"
  dota_dir="${dota%%$'\t'*}"
  dota_ok="${dota##*$'\t'}"
  if [ -z "$dota" ] || [ "$dota_ok" != 1 ] || [ ! -f "$dota_dir/game/dota/pak01_dir.vpk" ]; then
    open_url steam://install/570
    stop_setup "Dota 2 is needed: the heroes' models, effects and voices are built from your own copy of it.
Steam is opening its install page (it's free, about 40 GB). Run this again once it has finished downloading.
You never have to play it, and you can uninstall it after the first setup."
  fi
  export DEADLOCK_DIR="$deadlock_dir"
  export DEADLOCK_VPK="$deadlock_dir/game/citadel/pak01_dir.vpk"
  export DOTA_VPK="$dota_dir/game/dota/pak01_dir.vpk"
  note "Deadlock: $deadlock_dir"
  note "Dota 2:   $dota_dir"
}

assert_deadlock_closed() {
  if ps -eo args | grep -iqE '(^|[/\\ ])(deadlock|modlock-host)\.exe'; then
    stop_setup 'Deadlock (or a modlock server) is running. Close it, then run this again (the mod copies its files into Deadlock before it starts).'
  fi
}

# --- The tools ----------------------------------------------------------------

export PATH="$HOME/.local/bin:$PATH"
modlock="$HOME/.local/bin/modlock"

install_node() {
  if command -v node >/dev/null && [[ "$(node --version)" =~ ^v([0-9]+)\. ]] && [ "${BASH_REMATCH[1]}" -ge 22 ]; then return; fi
  local dir="$state/node" exe arch version name sums want
  exe="$(find "$dir" -path '*/bin/node' -type f 2>/dev/null | head -1 || true)"
  if [ -z "$exe" ]; then
    say 'Downloading Node.js (runs the build scripts; kept inside the mod folder)'
    case "$(uname -m)" in x86_64) arch=x64 ;; aarch64 | arm64) arch=arm64 ;; *) stop_setup "No Node.js download for $(uname -m); $(install_hint nodejs)" ;; esac
    version="$(curl -fsSL https://nodejs.org/dist/index.json | python3 -c '
import json, sys
print(next(r["version"] for r in json.load(sys.stdin) if r["lts"] and r["version"].startswith("v24.") and sys.argv[1] in r["files"]))' "linux-$arch")"
    name="node-$version-linux-$arch.tar.xz"
    curl -fsSL "https://nodejs.org/dist/$version/$name" -o "$state/$name"
    sums="$(curl -fsSL "https://nodejs.org/dist/$version/SHASUMS256.txt")"
    want="$(awk -v n="$name" '$2 == n { print $1 }' <<<"$sums")"
    if [ -z "$want" ] || [ "$(sha256sum "$state/$name" | cut -d' ' -f1)" != "$want" ]; then
      rm -f "$state/$name"
      echo 'the Node.js download did not match its checksum' >&2
      exit 1
    fi
    mkdir -p "$dir"
    tar -xJf "$state/$name" -C "$dir"
    rm -f "$state/$name"
    exe="$(find "$dir" -path '*/bin/node' -type f | head -1)"
  fi
  export PATH="$(dirname "$exe"):$PATH"
}

check_packages() {
  local missing=()
  command -v ffmpeg >/dev/null || missing+=(ffmpeg)
  command -v python3 >/dev/null || missing+=(python3)
  command -v curl >/dev/null || missing+=(curl)
  command -v xz >/dev/null || missing+=(xz)
  if [ ${#missing[@]} -gt 0 ]; then
    stop_setup "These programs are needed first (ffmpeg converts the Dota sounds):
    $(install_hint "${missing[@]}")
Then run this again."
  fi
}

install_modlock() {
  local want have
  want="$(json modlock)"
  want="${want#v}"
  if [ -x "$modlock" ] && [[ "$("$modlock" --version 2>/dev/null)" =~ v?([0-9]+\.[0-9]+\.[0-9]+) ]]; then
    have="${BASH_REMATCH[1]}"
    # Keep it when it's at least the pinned version.
    if [ "$(printf '%s\n%s\n' "$want" "$have" | sort -V | head -1)" = "$want" ]; then return; fi
  fi
  say "Installing modlock v$want (runs the mod's server)"
  curl -fsSL https://raw.githubusercontent.com/paralin/modlock/master/install.sh | MODLOCK_VERSION="v$want" sh
}

check_proton() {
  # Proton runs Deadlock's server and compiler. Steam installs it with Deadlock
  # once Deadlock has been started through it (or from Library > Tools).
  local why
  if ! why="$(cd "$mod" && node -e "import('./scripts/platform.mjs').then((p) => p.locateProton()).catch((e) => { console.log(e.message); process.exit(1) })" 2>&1)"; then
    open_url steam://install/1493710
    stop_setup "Proton is needed (Steam's way of running Windows games): $why
Steam is opening Proton Experimental's install page. Start Deadlock once from Steam too
(close it again at the menu), so Steam fetches everything Proton needs. Then run this again."
  fi
}

install_tools() {
  local tools="${MODLOCK_TOOLS_DIR:-$HOME/modlock-tools}"
  # The toolkit needs a plain path (ASCII, no % ! or quotes).
  if ! [[ "$tools" =~ ^[\ -~]+$ ]] || [[ "$tools" =~ [%!\"] ]]; then
    stop_setup "Your home folder's path ($HOME) has characters Modlock Tools can't use; set MODLOCK_TOOLS_DIR to a plain path, then run this again."
  fi
  export MODLOCK_TOOLS_DIR="$tools"
  if [ ! -f "$tools/game/bin/win64/resourcecompiler.exe" ]; then
    say "Installing Modlock Tools into $tools (Deadlock's compiler)"
    note 'This takes a while: about 3 GB, or 40 GB when Deadlock is on another drive.'
    note "It downloads a few of Deadlock's files with your Steam account: when it shows a QR code,"
    note 'scan it with the Steam app on your phone (Steam Guard > scan a QR code).'
    curl -fsSL https://raw.githubusercontent.com/paralin/modlock-sdk/master/install.sh | bash
  fi
  note "Modlock Tools: $tools"
  # Python for the model prep: the system's python3 (3.10 or newer), else uv's 3.14.
  if python3 -c 'import sys; sys.exit(sys.version_info < (3, 10))' 2>/dev/null; then
    export PYTHON=python3
  else
    command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | sh
    uv python find 3.14 >/dev/null 2>&1 || uv python install 3.14
    PYTHON="$(uv python find 3.14)"
    export PYTHON
  fi
}

# --- Building the heroes from Dota 2 ------------------------------------------

build_heroes() {
  local force="$1" stamp="$state/built.json" version
  version="$(json version)"
  if [ "$force" != 1 ] && [ -f "$stamp" ] &&
    python3 -c 'import json,sys; b=json.load(open(sys.argv[1])); sys.exit(not (b["version"]==sys.argv[2] and b["tools"]==sys.argv[3]))' "$stamp" "$version" "$MODLOCK_TOOLS_DIR"; then
    return
  fi
  say "Building $(json heroes) heroes from your Dota 2 files"
  note 'The first time takes 30-60 minutes: it exports every model, effect, icon and voice line'
  note 'from Dota 2 and compiles them for Deadlock. Later starts skip this.'
  (
    cd "$mod"
    # shellcheck disable=SC2046
    node assets/build.mjs $(json models) --no-scaffold --no-mount
    node scripts/voice.mjs
    # After the voice lines: they build the sound manifest these are added to.
    node scripts/dotasounds.mjs
    say 'Building the mod'
    "$modlock" build "$mod"
  )
  python3 -c 'import json,sys,datetime; json.dump({"version": sys.argv[2], "tools": sys.argv[3], "at": datetime.datetime.now().isoformat(timespec="seconds")}, open(sys.argv[1], "w"))' "$stamp" "$version" "$MODLOCK_TOOLS_DIR"
}

mount_mod() {
  say 'Copying the heroes into Deadlock'
  node "$mod/scripts/mount.mjs" mount
}

# --- Main ---------------------------------------------------------------------

printf '%sInvoker in Deadlock %s%s\n' "$green" "$(json version)" "$plain"
check_packages
find_games
install_node
if [ "$mode" = unmount ]; then
  assert_deadlock_closed
  node "$mod/scripts/mount.mjs" unmount
  say 'Removed. Deadlock is back to normal; play.sh puts the mod back.'
  exit 0
fi
assert_deadlock_closed
check_proton
install_modlock
install_tools
build_heroes "$([ "$mode" = rebuild ] && echo 1 || echo 0)"
[ "$mode" = build ] && exit 0
mount_mod

cd "$mod"
case "$mode" in
  join)
    [ -n "$code" ] || read -r -p "Join code (from your friend's window): " code
    say 'Joining your friend: Deadlock starts once you are in'
    "$modlock" join "$code"
    ;;
  host)
    say 'Starting Deadlock with the mod; send your friends the join code it prints'
    note 'Keep this window open while you play. Type /help in the game chat for the commands.'
    "$modlock" play --host
    ;;
  *)
    say 'Starting Deadlock with the mod'
    note 'Keep this window open while you play. Type /help in the game chat for the commands.'
    note 'Before a normal Deadlock match, run remove-from-deadlock.sh.'
    "$modlock" play
    ;;
esac
