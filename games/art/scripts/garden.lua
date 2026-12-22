-- The garden at dusk: scenery behind the arcade home page. The sky and the three layers tile
-- horizontally (x wraps), so they can scroll at different speeds. Run via ../generate.sh.
local lib = dofile(app.params.lib)
local out = app.params.out

local seed = 20261222
local function random(n) -- 0 .. n-1, deterministic so regenerating gives the same picture
  seed = (seed * 1103515245 + 12345) % 2147483648
  return math.floor(seed / 65536) % n
end

local BAYER = { { 0, 8, 2, 10 }, { 12, 4, 14, 6 }, { 3, 11, 1, 9 }, { 15, 7, 13, 5 } }
local function dither(x, y) return (BAYER[y % 4 + 1][x % 4 + 1] + 0.5) / 16 end

-- ---------------------------------------------------------------------------------------------------------------
-- Sky (16x180): dusk tones from night to sunset, blended with ordered dithering.
local SKY = { { 0, "1" }, { 40, "2" }, { 78, "3" }, { 104, "4" }, { 124, "5" }, { 140, "6" }, { 154, "7" }, { 168, "8" }, { 181, "8" } }
local sky = lib.newSprite(16, 180, 1)
local skyImage = lib.image(sky, 1)
for y = 0, 179 do
  for i = 1, #SKY - 1 do
    local from, to = SKY[i], SKY[i + 1]
    if y >= from[1] and y < to[1] then
      local t = (y - from[1]) / (to[1] - from[1])
      for x = 0, 15 do
        skyImage:drawPixel(x, y, lib.color(dither(x, y) < t and to[2] or from[2]))
      end
    end
  end
end
lib.tag(sky, "sky", 1)
sky:saveAs(out .. "/garden-sky.aseprite")

-- ---------------------------------------------------------------------------------------------------------------
-- Layers (256x72): far hills, trees, and the flower bed in front.
local W, H = 256, 72
local layers = lib.newSprite(W, H, 3)

local function put(image, x, y, key)
  if y >= 0 and y < H then image:drawPixel(x % W, y, lib.color(key)) end
end
local function wave(x, cycles, phase) return math.sin((x / W * cycles + phase) * 2 * math.pi) end

-- 1: hills with a lit rim and a line of tiny firs
local hills = lib.image(layers, 1)
local function hillTop(x) return math.floor(30 + 8 * wave(x, 2, 0.1) + 5 * wave(x, 3, 0.4) + 2 * wave(x, 7, 0.2)) end
for x = 0, W - 1 do
  local top = hillTop(x)
  for y = top, H - 1 do
    local t = (y - top) / 34
    put(hills, x, y, y == top and "5" or (dither(x, y) < t and "d" or "a"))
  end
end
for _ = 1, 26 do
  local cx, size = random(W), 5 + random(5)
  local base = hillTop(cx) + 2
  for i = 0, size do
    local half = math.floor(i / 2) - (i % 3 == 0 and i > 0 and 1 or 0)
    for x = -half, half do put(hills, cx + x, base - size + i, x < 0 and "a" or "d") end
  end
end

-- 2: round trees; leaves are discs lit from the sunset side (left)
local trees = lib.image(layers, 2)
local function disc(image, cx, cy, r, light, mid, dark)
  for y = -r, r do
    for x = -r, r do
      if x * x + y * y <= r * r + r * 0.6 then
        local lit = (-x - y * 1.2) / r + (dither(cx + x, cy + y) - 0.5) * 0.7
        put(image, cx + x, cy + y, lit > 0.95 and light or (lit > -0.35 and mid or dark))
      end
    end
  end
end
for x = 0, W - 1 do
  for y = 58 + math.floor(2 * wave(x, 3, 0)), H - 1 do put(trees, x, y, "f") end
end
for tree = 0, 8 do
  local cx = tree * 28 + 6 + random(12)
  local r = 8 + random(5)
  local cy = 40 - random(10)
  for y = cy, 62 do for x = -1, 1 do put(trees, cx + x, y, x < 0 and "d" or "f") end end
  disc(trees, cx - r + 3, cy + 5, r - 3, "4", "d", "f")
  disc(trees, cx + r - 3, cy + 6, r - 4, "4", "d", "f")
  disc(trees, cx, cy, r, "4", "d", "f")
end

-- 3: hedge and grass, ending in the page's soil colour so the picture runs into the page
local bed = lib.image(layers, 3)
for x = 0, W - 1, 7 do disc(bed, x + random(4), 46 + random(5), 7 + random(3), "j", "i", "l") end
for x = 0, W - 1 do
  for y = 50, H - 1 do
    local t = (y - 54) / 14
    put(bed, x, y, dither(x, y) < t and "x" or "l")
  end
end
for _ = 1, 150 do -- grass blades
  local x, h = random(W), 3 + random(6)
  local base, lean = 58 + random(5), random(3) - 1
  for i = 0, h do put(bed, x + (i > h / 2 and lean or 0), base - i, i > h - 2 and "j" or "i") end
end
local BLOOMS = { { "w", "Y" }, { "r", "y" }, { "p", "w" }, { "o", "y" }, { "C", "w" } }
for i = 0, 25 do
  local bloom = BLOOMS[random(#BLOOMS) + 1]
  local x, y = i * 10 + random(7), 40 + random(14)
  for dy = 1, 62 - y do put(bed, x, y + dy, dy % 5 == 3 and "j" or "h") end
  local size = i % 3 == 0 and 2 or 1 -- every third flower is a big one
  for dy = -size, size do
    for dx = -size, size do
      if math.abs(dx) + math.abs(dy) <= size + (size == 2 and 1 or 0) then put(bed, x + dx, y + dy, bloom[1]) end
    end
  end
  for dy = 0, size - 1 do for dx = 0, size - 1 do put(bed, x + dx, y + dy, bloom[2]) end end
end
for i, name in ipairs({ "hills", "trees", "bed" }) do lib.tag(layers, name, i) end
layers:saveAs(out .. "/garden-layers.aseprite")

-- ---------------------------------------------------------------------------------------------------------------
-- Props (48x48 cells): moon, two clouds, a hive on a stump.
local props = lib.newSprite(48, 48, 4)
local moon = lib.image(props, 1)
for y = -12, 12 do
  for x = -12, 12 do
    if x * x + y * y <= 150 then
      local shade = (x + y) / 17 + (dither(x + 24, y + 24) - 0.5) * 0.5
      moon:drawPixel(24 + x, 24 + y, lib.color(shade > 0.62 and "E" or (shade > 0.1 and "e" or "w")))
    end
  end
end
for _, crater in ipairs({ { -5, -4, 2 }, { 4, 1, 3 }, { -3, 6, 1 }, { 3, -7, 1 } }) do
  for y = -crater[3], crater[3] do
    for x = -crater[3], crater[3] do
      if x * x + y * y <= crater[3] * crater[3] then
        moon:drawPixel(24 + crater[1] + x, 24 + crater[2] + y, lib.color((x + y) < 0 and "E" or "e"))
      end
    end
  end
end
lib.tag(props, "moon", 1)

local CLOUDS = {
  { { 12, 27, 5 }, { 20, 23, 8 }, { 30, 25, 7 }, { 38, 28, 4 } },
  { { 14, 27, 4 }, { 22, 25, 6 }, { 31, 27, 4 } },
}
for n, puffs in ipairs(CLOUDS) do
  local image = lib.image(props, n + 1)
  for _, puff in ipairs(puffs) do
    for y = -puff[3], puff[3] do
      for x = -puff[3], puff[3] do
        local py = puff[2] + y
        if x * x + y * y <= puff[3] * puff[3] and py <= 30 then
          image:drawPixel(puff[1] + x, py, lib.color(py > 28 and "6" or (dither(puff[1] + x, py) < (py - 18) / 12 and "5" or "4")))
        end
      end
    end
  end
  lib.tag(props, "cloud" .. n, n + 1)
end

local hive = lib.image(props, 4)
lib.shadeAt(hive, { -- stump
  "..##################..", ".####################.", "..##################..", "...################...",
  "...################...", "...################...", "..##################..", ".####################.", "######################",
}, { ["#"] = "brown" }, 13, 37)
local function ring(half) return string.rep(".", 15 - half) .. string.rep("#", half * 2) .. string.rep(".", 15 - half) end
local y = 10
for i, half in ipairs({ 4, 8, 11, 13, 14, 14, 13 }) do -- skep: woven straw rings
  lib.shadeAt(hive, { ring(half), ring(half), ring(half) }, { ["#"] = i % 2 == 0 and "gold" or "yellow" }, 9, y)
  y = y + 4
end
lib.drawRows(hive, { "..mmmm..", ".mkkkkm.", "mkkkkkkm", "mkkkkkkm", "mkkkkkkm", "mkkkkkkm" }, 20, 30)
lib.tag(props, "hive", 4)
props:saveAs(out .. "/garden-props.aseprite")

-- ---------------------------------------------------------------------------------------------------------------
-- Bee (24x20), 4-frame wing beat. Faces right.
local BODY = {
  "....#kk##kk#....",
  "..###kk##kk###..",
  ".####kk##kk####.",
  "#####kk##kk##kk#",
  "#####kk##kk##kW#",
  "#####kk##kk#####",
  ".####kk##kk###r.",
  "..###kk##kk###..",
  "....#kk##kk#....",
}
local WINGS = {
  { "...kkk...kkk..", "..kWWck.kWWck.", "..kWcck.kWcck.", "..kWcckkWcck..", "...kcckkcck...", "....kkkkkk...." },
  { "..............", ".kkkk...kkkk..", "kWWcck.kWWcck.", "kWccckkWccck..", ".kkcckkkcck...", "...kkkkkkk...." },
  { "..............", "..............", "..............", "kkkkk..kkkkk..", "kWWcckkWWcck..", ".kkkkkkkkkkk.." },
}
local bee = lib.newSprite(24, 20, 4)
for n, wing in ipairs({ 1, 2, 3, 2 }) do
  local image = lib.image(bee, n)
  lib.shadeAt(image, BODY, { ["#"] = "yellow" }, 4, 8)
  lib.drawRows(image, WINGS[wing], 5, 3)
  lib.drawRows(image, { "..k", ".k.", "k.." }, 19, 6)
  bee.frames[n].duration = 0.05
end
lib.tag(bee, "bee", 1, 4)
bee:saveAs(out .. "/garden-bee.aseprite")

print("Garden art written to " .. out)
