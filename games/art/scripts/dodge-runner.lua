-- Dodge Runner art: the beetle courier, obstacles, pollen, three skies and the garden path. The hills, trees and
-- flower bed behind them come from garden.lua. Writes runner-*.aseprite into games/art/. Run via ../generate.sh.
local lib = dofile(app.params.lib)
local out = app.params.out

-- ---------------------------------------------------------------------------------------------------------------
-- Beetle (28x24), facing right: cyan shell, blue head, red scarf, a satchel with a letter on its back.
local BODY = {
  ".....#######........",
  "...###########......",
  "..#############.%%%.",
  ".##############%%%%%",
  ".##############%%Wk%",
  "###############%%Wk%",
  "###############%%%%%",
  "##############%%%%%.",
  ".eeeeeeeeeeeeee%%%..",
}
local SLIDE = {
  "....##########......",
  "..##############%%%.",
  ".###############%Wk%",
  "################%%%%",
  ".eeeeeeeeeeeeeee%%%.",
}
local MATERIALS = { ["#"] = "cyan", ["%"] = "blue" }
local SATCHEL = { "ewwwe", "nWqWn", "nnnnN", "NNNNm" }
local SCARF = { "RR", "RR", "Rq", "Rq", "qq" }
local ANTENNA = { "...kk", "..k..", ".k..." }
local RUN_LEGS = {
  { ".kk....kk...kk..", ".k.....k....k...", "kk....kk...kk..." },
  { "..kk..kk....kk..", "..kk...kk....k..", "...k....k....kk." },
  { "..kk...kk..kk...", "...k....kk..kk..", "...kk....k...kk." },
  { "..kk..kk...kk...", "..k...kk...kk...", "..kk..k....k...." },
}

local beetle = lib.newSprite(28, 24, 9)
-- (x, y) is the top-left of the body; the feet stand on the last row
local function drawBeetle(n, y, legs, tail)
  local image = lib.image(beetle, n)
  if legs then lib.drawRows(image, legs, 5, y + 10) end
  lib.shadeAt(image, BODY, MATERIALS, 4, y)
  lib.drawRows(image, SATCHEL, 9, y + 2)
  lib.drawRows(image, SCARF, 17, y + 3)
  lib.drawRows(image, tail, 14, y + 1)
  lib.drawRows(image, ANTENNA, 21, y - 1)
  return image
end
local TAILS = { { "R..", "RRR" }, { "...", "RRR" }, { ".R.", "RRR" }, { "...", "RRR" } }
for n = 1, 4 do
  drawBeetle(n, n % 2 == 0 and 10 or 11, RUN_LEGS[n], TAILS[n])
  beetle.frames[n].duration = 0.07
end
lib.tag(beetle, "run", 1, 4)

-- In the air it flies like a ladybird: both shell halves (elytra) swing up and forward from the neck, thin wings
-- unfold from under them and beat, and the soft striped body shows. The satchel hangs below.
local SHELL_HALF = {
  "..####........",
  ".#######......",
  ".#########....",
  "..##########..",
  "...##########.",
  "....##########",
  ".....#########",
  ".......#######",
  ".........####.",
}
local FLYING_BODY = {
  "....#D##D##D##.%%%..",
  "..#D##D##D##D#%%%%%.",
  ".##D##D##D##D#%%Wk%.",
  "#D##D##D##D##D%%Wk%.",
  ".##D##D##D##D#%%%%%.",
  "..eeeeeeeeeeee.%%%..",
}
local WINGS = {
  { y = 6, rows = {
    "..kkkkk.........",
    ".kWWWcckkk......",
    "kWWcWWWcccckk...",
    ".kkWWccWWWccck..",
    "...kkkkccccckk..",
    ".......kkkkk....",
  } },
  { y = 11, rows = {
    ".......kkkkkk...",
    "...kkkkWWWccck..",
    ".kkWWWWccccckk..",
    "kWWccWWcckkk....",
    "kccccckkk.......",
    ".kkkkk..........",
  } },
}
for n = 5, 6 do
  local image = lib.image(beetle, n)
  local wing = WINGS[n - 4]
  lib.shadeAt(image, SHELL_HALF, { ["#"] = "teal" }, 9, 1) -- the far half
  lib.drawRows(image, { "..k......k..", ".kk.....kk.." }, 7, 19)
  lib.drawRows(image, SATCHEL, 10, 19)
  lib.shadeAt(image, FLYING_BODY, { ["#"] = "blue", ["%"] = "blue" }, 4, 12)
  lib.drawRows(image, { "RR", "RR", "Rq", "qq" }, 17, 13)
  lib.drawRows(image, ANTENNA, 21, 10)
  lib.shadeAt(image, SHELL_HALF, { ["#"] = "cyan" }, 5, 2)
  lib.drawRows(image, wing.rows, 1, wing.y)
  beetle.frames[n].duration = 0.05
end
lib.tag(beetle, "jump", 5, 6)

for n = 7, 8 do
  local image = lib.image(beetle, n)
  lib.shadeAt(image, SLIDE, MATERIALS, 4, 18)
  lib.drawRows(image, { "ewwwe", "nWqWn", "NNNNm" }, 9, 18)
  lib.drawRows(image, { "RR", "RR", "Rq" }, 18, 19)
  lib.drawRows(image, n == 7 and { "RR.", ".RR" } or { "...", "RRR" }, 15, 17)
  lib.drawRows(image, { ".kkkk", "k...." }, 21, 17)
  beetle.frames[n].duration = 0.08
end
lib.tag(beetle, "slide", 7, 8)

-- Knocked over: on its back, legs in the air
local fallen = lib.image(beetle, 9)
local flipped = {}
for i = #BODY, 1, -1 do flipped[#flipped + 1] = (BODY[i]:gsub("Wk", "kk")) end
lib.shadeAt(fallen, flipped, MATERIALS, 4, 14)
lib.drawRows(fallen, { "k...k....k...k", ".k..k....k..k.", ".kk.kk..kk.kk." }, 6, 10)
lib.drawRows(fallen, { "RR", "RR", "Rq", "Rq" }, 17, 15)
lib.tag(beetle, "crash", 9)
beetle:saveAs(out .. "/runner-beetle.aseprite")

-- ---------------------------------------------------------------------------------------------------------------
-- Obstacles (32x24 cells, standing on the last row, centred).
local THINGS = {
  { name = "mushroom", materials = { ["#"] = "red", ["%"] = "cream" }, x = 9, rows = {
    "....######....", "..##WW######..", ".###WW###WW##.", "#########WW###", "##WW##########", "##WW####WW####", ".kkkkkkkkkkkk.",
    "....%%%%%%....", "....%%%%%%....", "....%%%%%%....", "...%%%%%%%%...", "...%%%%%%%%..." } },
  { name = "pot", materials = { ["#"] = "orange", ["+"] = "leaf", ["%"] = "brown" }, x = 7, rows = {
    "...++.......++....", "..++++..++.++++...", "...++++.++.+++....", ".....++++++++.....", ".......++++.......",
    ".################.", ".################.", ".################.", "...kkkkkkkkkkkk...", "...############...", "...############...",
    "...####%%%%####...", "...############...", "...############...", "....##########....", "....##########....", "....##########....",
    "....##########....", ".....########.....", ".....########....." } },
  { name = "bramble", materials = { ["#"] = "purple", ["%"] = "red" }, x = 1, rows = {
    "..............p...............", ".....p.......##......p........", "....##......####....##..p.....", "..####.....##..##..####.##....",
    ".##..##...##....####..####....", "##....##p##......##....##..p..", "#..%%..####...%%..##..####.##.", "...%%.##..##..%%...####..####.",
    "p.....##...##.......##....##.#", "##..###..p..##..p..####..###..", ".####.##.##..#####.#..####.##.", "..##...###....###.##...##...##",
    ".##.....##...##.###...##....##" } },
}
local things = lib.newSprite(32, 24, #THINGS)
for i, item in ipairs(THINGS) do
  lib.shadeAt(lib.image(things, i), item.rows, item.materials, item.x, 23 - #item.rows)
  lib.tag(things, item.name, i)
end
things:saveAs(out .. "/runner-things.aseprite")

-- ---------------------------------------------------------------------------------------------------------------
-- Flyers (24x20 cells, centred, two frames): a spider on a thread and a wasp facing left.
local flyers = lib.newSprite(24, 20, 4)
local SPIDER = {
  "...######...", "..########..", ".###pp#####.", ".##########.", ".#WW####WW#.", ".#Wk####kW#.", "..########..", "...######...",
}
local SPIDER_LEGS = {
  { ".kk..............kk.", "k..kk..........kk..k", "k....kk......kk....k", "...kk..........kk...", "..k..............k..", ".k................k.", ".k...kk......kk...k.", "....k..........k....", "....k..........k...." },
  { "..kk............kk..", ".k..k..........k..k.", ".k...kk......kk...k.", "...kk..........kk...", "..k..............k..", "..k..............k..", ".....kk......kk.....", "....k..........k....", "...k............k..." },
}
for n = 1, 2 do
  local image = lib.image(flyers, n)
  lib.drawRows(image, SPIDER_LEGS[n], 2, 7)
  lib.shadeAt(image, SPIDER, { ["#"] = "purple" }, 6, 7)
  flyers.frames[n].duration = 0.2
end
lib.tag(flyers, "spider", 1, 2)
local WASP = {
  "...........##k....", ".%%%%.####k##k##..", "%%%%%%####k##k###.", "%kW%%%####k##k####", "%kW%%%####k##k##kk", ".%%%%.####k##k##..", "...........##k....",
}
local WASP_WINGS = {
  { "...kkk.kkk...", "..kWck.kWck..", "...kWckkWck..", "....kcckkcck.", ".....kkkkkkk." },
  { ".............", ".............", "...kkkkkkkk..", "..kWWcckWWck.", "...kkkkkkkkk." },
}
for n = 1, 2 do
  local image = lib.image(flyers, n + 2)
  lib.shadeAt(image, WASP, { ["#"] = "orange", ["%"] = "red" }, 3, 9)
  lib.drawRows(image, WASP_WINGS[n], 8, 5)
  flyers.frames[n + 2].duration = 0.05
end
lib.tag(flyers, "wasp", 3, 4)
flyers:saveAs(out .. "/runner-flyers.aseprite")

-- ---------------------------------------------------------------------------------------------------------------
-- Pollen (11x11): a seed that glints.
local pollen = lib.newSprite(11, 11, 4)
local SEEDS = {
  { "..##..", ".####.", "##W###", "######", ".####.", "..##.." },
  { "..##..", ".#W##.", "#WW###", "######", ".####.", "..##.." },
  { "..##..", ".###..", ".#W##.", ".####.", ".####.", "..##.." },
  { "..##..", ".####.", "######", "######", ".####.", "..##.." },
}
for n, rows in ipairs(SEEDS) do
  lib.shadeAt(lib.image(pollen, n), rows, { ["#"] = "yellow" }, 3, 3)
  pollen.frames[n].duration = 0.1
end
lib.tag(pollen, "pollen", 1, 4)
pollen:saveAs(out .. "/runner-pollen.aseprite")

-- ---------------------------------------------------------------------------------------------------------------
-- Skies (16x190, tile sideways) with ordered dithering.
local BAYER = { { 0, 8, 2, 10 }, { 12, 4, 14, 6 }, { 3, 11, 1, 9 }, { 15, 7, 13, 5 } }
local function dither(x, y) return (BAYER[y % 4 + 1][x % 4 + 1] + 0.5) / 16 end
local SKIES = {
  { name = "dusk", stops = { { 0, "1" }, { 50, "2" }, { 84, "3" }, { 108, "4" }, { 126, "5" }, { 142, "6" }, { 158, "7" }, { 190, "8" } } },
  { name = "night", stops = { { 0, "x" }, { 50, "1" }, { 96, "2" }, { 134, "3" }, { 190, "4" } } },
  { name = "dawn", stops = { { 0, "3" }, { 50, "4" }, { 84, "5" }, { 108, "6" }, { 130, "7" }, { 150, "8" }, { 190, "w" } } },
}
local sky = lib.newSprite(16, 190, #SKIES)
for n, look in ipairs(SKIES) do
  local image = lib.image(sky, n)
  for i = 1, #look.stops - 1 do
    local from, to = look.stops[i], look.stops[i + 1]
    for y = from[1], to[1] - 1 do
      local t = (y - from[1]) / (to[1] - from[1])
      for x = 0, 15 do image:drawPixel(x, y, lib.color(dither(x, y) < t and to[2] or from[2])) end
    end
  end
  lib.tag(sky, look.name, n)
end
sky:saveAs(out .. "/runner-sky.aseprite")

-- ---------------------------------------------------------------------------------------------------------------
-- Garden path (64x28, tiles sideways): turf, warm earth with stones, fading into the dark.
local seed = 77
local function random(n)
  seed = (seed * 1103515245 + 12345) % 2147483648
  return math.floor(seed / 65536) % n
end
local ground = lib.newSprite(64, 28, 1)
local path = lib.image(ground, 1)
for x = 0, 63 do
  for y = 0, 27 do
    local key
    if y == 0 then key = "g" elseif y == 1 then key = "G" elseif y == 2 then key = "h"
    elseif y < 5 then key = "m"
    elseif y < 13 then key = dither(x, y) < (y - 5) / 9 and "m" or "N"
    else key = dither(x, y) < (y - 13) / 12 and "x" or "m" end
    path:drawPixel(x, y, lib.color(key))
  end
  for y = 3, 2 + random(3) do path:drawPixel(x, y, lib.color("h")) end -- roots of the turf
end
for _ = 1, 9 do -- stones
  local x, y, w = random(60), 8 + random(12), 2 + random(3)
  for i = 0, w - 1 do
    path:drawPixel((x + i) % 64, y, lib.color("n"))
    path:drawPixel((x + i) % 64, y + 1, lib.color("K"))
  end
end
lib.tag(ground, "path", 1)
ground:saveAs(out .. "/runner-ground.aseprite")

print("Dodge Runner art written to " .. out)
