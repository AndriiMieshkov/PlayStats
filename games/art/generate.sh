#!/usr/bin/env bash
# Re-creates the .aseprite sources from the Lua scripts. This OVERWRITES hand edits made in Aseprite,
# so only run it when changing the scripts. To publish edits, run ./export.sh instead.
set -euo pipefail
cd "$(dirname "$0")"
ASEPRITE=${ASEPRITE:-/Applications/Aseprite.app/Contents/MacOS/aseprite}
for script in scripts/*.lua; do
  [[ "$(basename "$script")" == lib.lua ]] && continue
  "$ASEPRITE" --batch --script-param lib="$PWD/scripts/lib.lua" --script-param out="$PWD" --script "$script"
done
