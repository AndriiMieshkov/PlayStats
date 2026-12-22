-- Shared helpers for the PlayStats art scripts (run by Aseprite in batch mode, see ../generate.sh).
--
-- Sprites are described as masks, one character per pixel:
--   '.'            transparent
--   '#', '%', '+'  a *material*: shaded with a three-tone ramp (see RAMPS), lit from the top-left
--   any letter     that exact palette colour (see PALETTE), e.g. 'W' for a white highlight
-- shade() turns a mask into finished pixel art with a 1px dark outline around the whole shape.

local lib = {}

-- Palette shared by every game sprite (also written to art/palette.gpl): 32 object colours, then the dusk tones
-- used by the garden scenery.
lib.PALETTE = {
  { key = "k", hex = "1a1423", name = "outline" },
  { key = "K", hex = "3b2d57", name = "shadow" },
  { key = "W", hex = "ffffff", name = "white" },
  { key = "w", hex = "fff6e0", name = "cream" },
  { key = "e", hex = "e8dcc4", name = "cream shade" },
  { key = "E", hex = "c9b896", name = "cream dark" },
  { key = "s", hex = "a8b5c4", name = "light grey" },
  { key = "S", hex = "5f6b7a", name = "dark grey" },
  { key = "r", hex = "ff7b7b", name = "light red" },
  { key = "R", hex = "e8434f", name = "red" },
  { key = "q", hex = "a02336", name = "dark red" },
  { key = "o", hex = "ffb35c", name = "light orange" },
  { key = "O", hex = "f5862e", name = "orange" },
  { key = "y", hex = "fff07a", name = "light yellow" },
  { key = "Y", hex = "ffd23f", name = "yellow" },
  { key = "u", hex = "d08a1f", name = "gold" },
  { key = "g", hex = "a8f29a", name = "light green" },
  { key = "G", hex = "5ad36a", name = "green" },
  { key = "h", hex = "2f8a45", name = "dark green" },
  { key = "c", hex = "b3f4ff", name = "light cyan" },
  { key = "C", hex = "5fd8f0", name = "cyan" },
  { key = "t", hex = "2a9cbf", name = "teal" },
  { key = "b", hex = "6b97ff", name = "light blue" },
  { key = "B", hex = "3a5fd6", name = "blue" },
  { key = "D", hex = "233a8f", name = "dark blue" },
  { key = "p", hex = "d9a3ff", name = "light purple" },
  { key = "P", hex = "b065e8", name = "purple" },
  { key = "v", hex = "6c33a8", name = "dark purple" },
  { key = "V", hex = "4a2275", name = "deep purple" },
  { key = "n", hex = "c88a5a", name = "light brown" },
  { key = "N", hex = "9a5b34", name = "brown" },
  { key = "m", hex = "5e3420", name = "dark brown" },
  { key = "1", hex = "1b1433", name = "night" },
  { key = "2", hex = "2a1c4d", name = "dusk 1" },
  { key = "3", hex = "432a6b", name = "dusk 2" },
  { key = "4", hex = "6a3680", name = "dusk 3" },
  { key = "5", hex = "9b4687", name = "dusk 4" },
  { key = "6", hex = "d0607f", name = "dusk 5" },
  { key = "7", hex = "f08c6c", name = "dusk 6" },
  { key = "8", hex = "ffc47c", name = "sunset" },
  { key = "a", hex = "5b3476", name = "far hill" },
  { key = "d", hex = "3c2659", name = "hill" },
  { key = "f", hex = "2b2148", name = "tree shade" },
  { key = "i", hex = "1c3a45", name = "dusk leaf" },
  { key = "j", hex = "2f6153", name = "dusk leaf light" },
  { key = "l", hex = "16232f", name = "dusk leaf shade" },
  { key = "x", hex = "14101f", name = "soil" },
}

local colorOf = {}
for _, entry in ipairs(lib.PALETTE) do
  local hex = entry.hex
  colorOf[entry.key] = app.pixelColor.rgba(tonumber(hex:sub(1, 2), 16), tonumber(hex:sub(3, 4), 16),
    tonumber(hex:sub(5, 6), 16), 255)
end

-- Named three-tone ramps (light, mid, dark) used as materials
lib.RAMPS = {
  red = { "r", "R", "q" },
  yellow = { "y", "Y", "u" },
  gold = { "Y", "u", "N" },
  cyan = { "c", "C", "t" },
  ice = { "W", "c", "C" },
  teal = { "C", "t", "D" },
  glass = { "W", "c", "s" },
  blue = { "b", "B", "D" },
  purple = { "p", "P", "v" },
  green = { "g", "G", "h" },
  cream = { "W", "w", "e" },
  creamDark = { "w", "e", "E" },
  brown = { "n", "N", "m" },
  silver = { "W", "s", "S" },
  orange = { "o", "O", "N" },
  lavender = { "W", "p", "P" },
  straw = { "y", "Y", "u" },
  leaf = { "g", "G", "h" },
}

function lib.color(key)
  local c = colorOf[key]
  assert(c, "unknown palette key " .. tostring(key))
  return c
end

-- Writes the palette as a GIMP palette (Aseprite can load it: Palette > Load Palette).
function lib.writePalette(path)
  local file = assert(io.open(path, "w"))
  file:write("GIMP Palette\nName: PlayStats\nColumns: 8\n#\n")
  for _, entry in ipairs(lib.PALETTE) do
    local hex = entry.hex
    file:write(string.format("%3d %3d %3d\t%s\n", tonumber(hex:sub(1, 2), 16), tonumber(hex:sub(3, 4), 16),
      tonumber(hex:sub(5, 6), 16), entry.name))
  end
  file:close()
end

local function asPalette()
  local palette = Palette(#lib.PALETTE + 1)
  palette:setColor(0, Color { r = 0, g = 0, b = 0, a = 0 })
  for i, entry in ipairs(lib.PALETTE) do
    local hex = entry.hex
    palette:setColor(i, Color { r = tonumber(hex:sub(1, 2), 16), g = tonumber(hex:sub(3, 4), 16),
      b = tonumber(hex:sub(5, 6), 16), a = 255 })
  end
  return palette
end

-- New RGB sprite with `frames` empty frames, the PlayStats palette loaded for editing, and a layer named "art".
function lib.newSprite(width, height, frames)
  local sprite = Sprite(width, height, ColorMode.RGB)
  sprite:setPalette(asPalette())
  sprite.layers[1].name = "art"
  for _ = 2, frames do
    sprite:newEmptyFrame()
  end
  return sprite
end

-- Image for frame `n` (1-based) of the sprite's only layer.
function lib.image(sprite, n)
  local layer = sprite.layers[1]
  local cel = layer:cel(n) or sprite:newCel(layer, n, Image(sprite.width, sprite.height, ColorMode.RGB))
  return cel.image
end

-- Names a single frame (or a range) so the exported sheet can look frames up by name.
function lib.tag(sprite, name, from, to)
  local tag = sprite:newTag(from, to or from)
  tag.name = name
  return tag
end

-- Draws fixed-colour rows ('.' = transparent) at (ox, oy).
function lib.drawRows(image, rows, ox, oy)
  for y, row in ipairs(rows) do
    for x = 1, #row do
      local key = row:sub(x, x)
      if key ~= "." then
        image:drawPixel(ox + x - 1, oy + y - 1, lib.color(key))
      end
    end
  end
end

-- Turns a material mask into shaded pixel art centred on an image of size (width, height).
-- materials maps material symbols to ramp names, e.g. { ["#"] = "red", ["%"] = "gold" }.
-- Pass position = { x, y } to place the mask's top-left pixel there instead of centring (for animation frames
-- where a body must stay put while other parts move).
function lib.shade(image, rows, materials, width, height, position)
  local h, w = #rows, #rows[1]
  for i, row in ipairs(rows) do
    assert(#row == w, string.format("mask row %d is %d wide, expected %d", i, #row, w))
  end
  local function at(x, y)
    if y < 1 or y > h or x < 1 or x > w then return "." end
    return rows[y]:sub(x, x)
  end
  -- bounding box of the shape, used for centring and the light gradient
  local x0, y0, x1, y1 = w, h, 1, 1
  for y = 1, h do
    for x = 1, w do
      if at(x, y) ~= "." then
        x0, y0, x1, y1 = math.min(x0, x), math.min(y0, y), math.max(x1, x), math.max(y1, y)
      end
    end
  end
  -- centre the shape plus its 1px outline, unless a position is given
  local ox = math.floor((width - (x1 - x0 + 3)) / 2) - x0 + 2
  local oy = math.floor((height - (y1 - y0 + 3)) / 2) - y0 + 2
  if position then
    ox, oy = position.x, position.y
  end

  for y = y0 - 1, y1 + 1 do
    for x = x0 - 1, x1 + 1 do
      local key = at(x, y)
      local px, py = ox + x - 1, oy + y - 1
      if key == "." then
        -- outline: empty pixel touching the shape (4-neighbourhood)
        if at(x - 1, y) ~= "." or at(x + 1, y) ~= "." or at(x, y - 1) ~= "." or at(x, y + 1) ~= "." then
          image:drawPixel(px, py, lib.color("k"))
        end
      elseif materials[key] then
        local ramp = assert(lib.RAMPS[materials[key]], "unknown ramp " .. materials[key])
        local function other(nx, ny) return at(nx, ny) ~= key end
        local tone
        if other(x + 1, y) or other(x, y + 1) then
          tone = 3 -- rim facing away from the light
        elseif other(x - 1, y) or other(x, y - 1) then
          tone = 1 -- rim facing the light
        else
          local t = ((x - x0) / math.max(1, x1 - x0) + (y - y0) / math.max(1, y1 - y0)) / 2
          tone = t < 0.3 and 1 or (t > 0.72 and 3 or 2)
        end
        image:drawPixel(px, py, lib.color(ramp[tone]))
      else
        image:drawPixel(px, py, lib.color(key))
      end
    end
  end
end

-- Same as shade, with the mask's top-left pixel at (x, y).
function lib.shadeAt(image, rows, materials, x, y)
  lib.shade(image, rows, materials, image.width, image.height, { x = x, y = y })
end

-- Ordered dithering: a threshold 0..1 for each pixel, from a 4x4 Bayer matrix. Draw the second colour where the mix
-- is above it.
local BAYER = { { 0, 8, 2, 10 }, { 12, 4, 14, 6 }, { 3, 11, 1, 9 }, { 15, 7, 13, 5 } }
function lib.dither(x, y) return (BAYER[y % 4 + 1][x % 4 + 1] + 0.5) / 16 end

-- Fills the image with a vertical dithered gradient; stops = { { y, palette key }, ... } from top to bottom.
function lib.drawSky(image, stops)
  for i = 1, #stops - 1 do
    local from, to = stops[i], stops[i + 1]
    for y = from[1], to[1] - 1 do
      local t = (y - from[1]) / (to[1] - from[1])
      for x = 0, image.width - 1 do image:drawPixel(x, y, lib.color(lib.dither(x, y) < t and to[2] or from[2])) end
    end
  end
end

return lib
