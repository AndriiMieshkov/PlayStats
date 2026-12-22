-- Stack Tower: painted hive boxes, the stand they are stacked on, and a sky that climbs from dusk to the stars.
-- Writes stack-boxes, stack-stand and stack-sky .aseprite files. Run through ../generate.sh.
local lib = dofile(app.params["lib"])
local out = app.params["out"]

-- ---------------------------------------------------------------------------------------------------------------
-- Boxes, 24x12 each: 4 px left end, a 16 px middle that repeats, 4 px right end. The game builds any width from
-- them (stack-tower/boxes.js). Only the bottom has an outline, so stacked boxes share one line.
local COLOURS = { "cyan", "green", "yellow", "orange", "red", "purple", "blue" }
local W, H = 24, 12
local boxes = lib.newSprite(W, H, #COLOURS + 2)
for n, name in ipairs(COLOURS) do
  local image = lib.image(boxes, n)
  local light, mid, dark = table.unpack(lib.RAMPS[name])
  local function put(x, y, key) image:drawPixel(x, y, lib.color(key)) end
  for y = 0, H - 1 do
    for x = 0, W - 1 do
      local key = mid
      if y == H - 1 or x == 0 or x == W - 1 then key = "k"
      elseif y == 0 then key = light
      elseif y == H - 2 or x == W - 2 then key = dark
      elseif x == 1 then key = light end
      put(x, y, key)
    end
  end
  for x = 9, 14 do -- the hand hold
    put(x, 4, "k")
    put(x, 5, dark)
    put(x, 6, light)
  end
  for _, at in ipairs({ { 5, 3 }, { 6, 3 }, { 17, 7 }, { 18, 7 }, { 19, 7 }, { 6, 8 } }) do put(at[1], at[2], dark) end -- grain
  lib.tag(boxes, name, n)
end
-- Sawn ends: raw wood where a box was trimmed (drawn over the first or last 4 px)
local SAWN = { "knwn", "knen", "knwn", "kneN", "knwn", "kNen", "knwn", "knen", "kneN", "knwn", "kNNN", "kkkk" }
for side = 0, 1 do
  local image = lib.image(boxes, #COLOURS + 1 + side)
  for y, row in ipairs(SAWN) do lib.drawRows(image, { side == 0 and row or row:reverse() }, side == 0 and 0 or 20, y - 1) end
  lib.tag(boxes, side == 0 and "sawn-left" or "sawn-right", #COLOURS + 1 + side)
end
boxes:saveAs(out .. "/stack-boxes.aseprite")

-- ---------------------------------------------------------------------------------------------------------------
-- The stand: a low wooden bench, 88x12
local stand = lib.newSprite(88, 12, 1)
local rows = {}
for y = 1, 10 do
  local row = {}
  for x = 1, 86 do
    local leg = (x >= 9 and x <= 16) or (x >= 71 and x <= 78)
    row[x] = (y <= 4 or leg) and "#" or "."
  end
  rows[y] = table.concat(row)
end
lib.shadeAt(lib.image(stand, 1), rows, { ["#"] = "brown" }, 1, 1)
lib.tag(stand, "bench", 1)
stand:saveAs(out .. "/stack-stand.aseprite")

-- ---------------------------------------------------------------------------------------------------------------
-- Skies, 16x256, tile sideways
local BAYER = { { 0, 8, 2, 10 }, { 12, 4, 14, 6 }, { 3, 11, 1, 9 }, { 15, 7, 13, 5 } }
local SKIES = {
  { name = "dusk", stops = { { 0, "1" }, { 50, "2" }, { 104, "3" }, { 140, "4" }, { 166, "5" }, { 186, "6" }, { 208, "7" }, { 256, "8" } } },
  { name = "night", stops = { { 0, "x" }, { 90, "1" }, { 160, "2" }, { 215, "3" }, { 256, "4" } } },
  { name = "stars", stops = { { 0, "x" }, { 170, "x" }, { 256, "1" } } },
}
local sky = lib.newSprite(16, 256, #SKIES)
for n, look in ipairs(SKIES) do
  local image = lib.image(sky, n)
  for i = 1, #look.stops - 1 do
    local from, to = look.stops[i], look.stops[i + 1]
    for y = from[1], to[1] - 1 do
      local t = (y - from[1]) / (to[1] - from[1])
      for x = 0, 15 do
        image:drawPixel(x, y, lib.color((BAYER[y % 4 + 1][x % 4 + 1] + 0.5) / 16 < t and to[2] or from[2]))
      end
    end
  end
  lib.tag(sky, look.name, n)
end
sky:saveAs(out .. "/stack-sky.aseprite")
print("Stack Tower art written to " .. out)
