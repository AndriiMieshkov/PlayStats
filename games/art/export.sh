#!/usr/bin/env bash
# Exports the .aseprite sources to the sprite sheets the games load (games/assets/<game>.png + .json).
# Frames are named "<file>/<tag>-<frame>", e.g. "memory-icons/heart-0" or "sparkle/sparkle-2".
set -euo pipefail
cd "$(dirname "$0")"
ASEPRITE=${ASEPRITE:-/Applications/Aseprite.app/Contents/MacOS/aseprite}

export_sheet() { # name sources...
  local name=$1; shift
  "$ASEPRITE" --batch "$@" \
    --sheet "../assets/$name.png" --data "../assets/$name.json" \
    --format json-array --sheet-pack --inner-padding 0 \
    --filename-format "{title}/{tag}-{tagframe}" --list-tags
  echo "exported assets/$name.png"
}

export_sheet memory-flip memory-icons.aseprite memory-cards.aseprite sparkle.aseprite
export_sheet hive-mind hive-bees.aseprite hive-hives.aseprite hive-flowers.aseprite hive-grass.aseprite
export_sheet queen-bees queen-bees.aseprite
export_sheet stack-tower stack-boxes.aseprite stack-stand.aseprite stack-sky.aseprite
export_sheet garden garden-sky.aseprite garden-layers.aseprite garden-props.aseprite garden-bee.aseprite
export_sheet dodge-runner runner-beetle.aseprite runner-things.aseprite runner-flyers.aseprite runner-pollen.aseprite runner-sky.aseprite runner-ground.aseprite

# Favicon: 32 px for browser tabs, 192 px for phone home screens (nearest-neighbour scaling keeps it crisp)
"$ASEPRITE" --batch favicon.aseprite --scale 2 --save-as ../favicon.png
"$ASEPRITE" --batch favicon.aseprite --scale 12 --save-as ../apple-touch-icon.png
echo "exported favicon.png, apple-touch-icon.png"
