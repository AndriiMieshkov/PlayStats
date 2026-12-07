-- Hive Mind art: bees (2-frame wing flap; player yellow, rival lavender), straw skep hives, meadow flowers,
-- a honey drop and a grass tile. Writes .aseprite sources into games/art/. Run via ../generate.sh.
local lib = dofile(app.params.lib)
local out = app.params.out

-- ---------------------------------------------------------------------------------------------------------------
-- Bees (12x10): striped body shaded with lib.shadeAt at a fixed spot so only the wings move between frames.
local BODY = {
  ".#k#k##.",
  "##k#k###",
  "##k#k#W#",
  ".#k#k##.",
}
local WINGS = {
  { -- up
    "...kk.kk....",
    "..kWWkWWk...",
    "..kcWkcWk...",
  },
  { -- down: wings flattened against the body
    "............",
    "............",
    ".kkWWkWWkk..",
  },
}

local bees = lib.newSprite(12, 10, 4)
for team, ramp in ipairs({ "yellow", "lavender" }) do
  for frame = 1, 2 do
    local n = (team - 1) * 2 + frame
    local image = lib.image(bees, n)
    lib.shadeAt(image, BODY, { ["#"] = ramp }, 2, 5)
    lib.drawRows(image, WINGS[frame], 0, 1)
    bees.frames[n].duration = 0.08
  end
  lib.tag(bees, team == 1 and "bee" or "rival", (team - 1) * 2 + 1, (team - 1) * 2 + 2)
end
bees:saveAs(out .. "/hive-bees.aseprite")

-- ---------------------------------------------------------------------------------------------------------------
-- Hives (22x20): a straw skep with woven rings, a dark entrance and a team pennant.
local SKEP = {
  "......######......",
  "....##########....",
  "...++++++++++++...",
  "..##############..",
  "..++++++++++++++..",
  ".################.",
  ".++++++++++++++++.",
  "########kkk#######",
  "++++++++kkk+++++++",
  "##################",
}
local PENNANTS = {
  player = { "kk....", "kYYk..", "kYYYYk", "kYYk..", "kk....", "k....." },
  rival = { "kk....", "kppk..", "kppppk", "kppk..", "kk....", "k....." },
}
local hives = lib.newSprite(22, 20, 2)
for i, team in ipairs({ "player", "rival" }) do
  local image = lib.image(hives, i)
  lib.shadeAt(image, SKEP, { ["#"] = "straw", ["+"] = "brown" }, 2, 9)
  lib.drawRows(image, PENNANTS[team], 10, 2)
  lib.tag(hives, team, i)
end
hives:saveAs(out .. "/hive-hives.aseprite")

-- ---------------------------------------------------------------------------------------------------------------
-- Flowers and the honey drop (7x9, centred).
local SMALL = {
  { name = "daisy", materials = { ["#"] = "cream", ["%"] = "yellow" },
    rows = { ".#.#.", "#%%%#", ".%%%.", "#%%%#", ".#.#." } },
  { name = "tulip", materials = { ["#"] = "red", ["+"] = "leaf" },
    rows = { "#.#.#", "#####", "#####", ".###.", "..+..", "..+.." } },
  { name = "bluebell", materials = { ["#"] = "purple", ["+"] = "leaf" },
    rows = { "..+..", ".###.", "#####", "#####", "#.#.#" } },
  { name = "drop", materials = { ["#"] = "gold" },
    rows = { "..#..", ".###.", ".###.", "#####", "#W###", "#####", ".###." } },
}
local small = lib.newSprite(7, 9, #SMALL)
for i, item in ipairs(SMALL) do
  lib.shade(lib.image(small, i), item.rows, item.materials, 7, 9)
  lib.tag(small, item.name, i)
end
small:saveAs(out .. "/hive-flowers.aseprite")

-- ---------------------------------------------------------------------------------------------------------------
-- Grass tile (16x16, tiles seamlessly): a calm dark green with a few short blades, so flowers stand out.
local grass = lib.newSprite(16, 16, 1)
local tile = lib.image(grass, 1)
local seed = 1234
local function rand(n) -- small LCG so the tile is reproducible
  seed = (seed * 1103515245 + 12345) % 2147483648
  return seed % n
end
for y = 0, 15 do
  for x = 0, 15 do
    tile:drawPixel(x, y, lib.color("h"))
  end
end
for _ = 1, 12 do -- blades: two pixels of mid green
  local x, y = rand(16), rand(16)
  tile:drawPixel(x, y, lib.color("G"))
  tile:drawPixel(x, (y + 1) % 16, lib.color("G"))
end
lib.tag(grass, "grass", 1)
grass:saveAs(out .. "/hive-grass.aseprite")

print("Hive Mind art written to " .. out)
