#!/usr/bin/env bash
# Invoker in Deadlock: see README.txt
exec "$(dirname "$(readlink -f "$0")")/mod/release/launch.sh" unmount "$@"
