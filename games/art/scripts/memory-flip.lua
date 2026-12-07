-- Memory Flip art: card icons (16x16), card faces/back (30x38) and a match sparkle (9x9, 4 frames).
-- Writes .aseprite sources into games/art/. Run via ../generate.sh; edit the results freely in Aseprite.
local lib = dofile(app.params.lib)
local out = app.params.out

-- ---------------------------------------------------------------------------------------------------------------
-- Icons: '#' '%' '+' are shaded materials (see materials), 'W' is a fixed white highlight.
local ICONS = {
  {
    name = "heart", materials = { ["#"] = "red" },
    rows = {
      "...###....###...",
      "..#WW##..#####..",
      ".#W############.",
      ".##############.",
      ".##############.",
      "..############..",
      "...##########...",
      "....########....",
      ".....######.....",
      "......####......",
      ".......##.......",
    },
  },
  {
    name = "star", materials = { ["#"] = "yellow" },
    rows = {
      ".......##.......",
      ".......##.......",
      "......####......",
      ".....#W####.....",
      ".##############.",
      "..############..",
      "...##########...",
      "....########....",
      "....########....",
      "...####..####...",
      "...###....###...",
      "..###......###..",
      "..##........##..",
    },
  },
  {
    name = "gem", materials = { ["#"] = "cyan", ["%"] = "ice" },
    rows = {
      "....########....",
      "...#%%#%%#%%#...",
      "..#W##########..",
      ".##############.",
      "..############..",
      "...##########...",
      "....########....",
      ".....######.....",
      "......####......",
      ".......##.......",
    },
  },
  {
    name = "key", materials = { ["#"] = "yellow" },
    rows = {
      "....######......",
      "...#W######.....",
      "...##....##.....",
      "...##....##.....",
      "...########.....",
      "....######......",
      "......##........",
      "......##........",
      "......#####.....",
      "......##........",
      "......####......",
      "......##........",
      "......##........",
    },
  },
  {
    name = "potion", materials = { ["#"] = "purple", ["%"] = "glass", ["+"] = "brown" },
    rows = {
      "......++++......",
      "......++++......",
      ".......%%.......",
      ".......%%.......",
      "......%%%%......",
      "....%%%%%%%%....",
      "...%W%%%%%%%%...",
      "...##########...",
      "..############..",
      "..#W##########..",
      "..############..",
      "...##########...",
      "....########....",
    },
  },
  {
    name = "coin", materials = { ["#"] = "yellow", ["%"] = "gold" },
    rows = {
      ".....######.....",
      "...##########...",
      "..####%%%%####..",
      "..##W%####%###..",
      ".###%######%###.",
      ".###%######%###.",
      ".###%######%###.",
      ".###%######%###.",
      "..###%####%###..",
      "..####%%%%####..",
      "...##########...",
      ".....######.....",
    },
  },
  {
    name = "mushroom", materials = { ["#"] = "red", ["%"] = "cream", ["+"] = "creamDark" },
    rows = {
      ".....######.....",
      "...##########...",
      "..###WW####W##..",
      ".###WWWW###WW##.",
      ".##WWW######WW#.",
      ".##############.",
      ".++++++++++++++.",
      ".....%%%%%%.....",
      ".....%%%%%%.....",
      ".....%%%%%%.....",
      "......%%%%......",
    },
  },
  {
    name = "shield", materials = { ["#"] = "blue", ["%"] = "yellow", ["+"] = "silver" },
    rows = {
      ".++++++++++++++.",
      ".+#####%%#####+.",
      ".+#W###%%#####+.",
      ".+#####%%#####+.",
      ".+%%%%%%%%%%%%+.",
      ".+%%%%%%%%%%%%+.",
      ".+#####%%#####+.",
      "..+####%%####+..",
      "..+####%%####+..",
      "...+###%%###+...",
      "....+##%%##+....",
      ".....+#%%#+.....",
      "......++++......",
    },
  },
}

local icons = lib.newSprite(16, 16, #ICONS)
for i, icon in ipairs(ICONS) do
  lib.shade(lib.image(icons, i), icon.rows, icon.materials, 16, 16)
  lib.tag(icons, icon.name, i)
end
icons:saveAs(out .. "/memory-icons.aseprite")

-- ---------------------------------------------------------------------------------------------------------------
-- Cards (30x38): rounded 2px corners, 1px outline, bevelled fill.
local W, H = 30, 38

local function inside(x, y)
  if x < 0 or y < 0 or x >= W or y >= H then return false end
  local cx = (x < 2) and (2 - x) or ((x > W - 3) and (x - (W - 3)) or 0)
  local cy = (y < 2) and (2 - y) or ((y > H - 3) and (y - (H - 3)) or 0)
  return cx + cy < 3 -- cut a small diagonal at each corner
end

local function isEdge(x, y)
  return inside(x, y) and not (inside(x - 1, y) and inside(x + 1, y) and inside(x, y - 1) and inside(x, y + 1))
end

-- Fills the card: outline colour on the edge, then light/mid/dark bevel just inside it.
local function drawCard(image, outline, light, mid, dark)
  for y = 0, H - 1 do
    for x = 0, W - 1 do
      if inside(x, y) then
        local key
        if isEdge(x, y) then
          key = outline
        elseif isEdge(x - 1, y) or isEdge(x, y - 1) then
          key = light
        elseif isEdge(x + 1, y) or isEdge(x, y + 1) then
          key = dark
        else
          key = mid
        end
        image:drawPixel(x, y, lib.color(key))
      end
    end
  end
end

local cards = lib.newSprite(W, H, 3)

-- 1. face: cream card for the icon
drawCard(lib.image(cards, 1), "k", "W", "w", "e")
lib.tag(cards, "face", 1)

-- 2. matched: same card with a green frame
local matched = lib.image(cards, 2)
drawCard(matched, "h", "g", "w", "G")
lib.tag(cards, "matched", 2)

-- 3. back: deep purple with a diamond lattice, inner frame, gold corners and emblem
local back = lib.image(cards, 3)
drawCard(back, "k", "p", "V", "v")
for y = 4, H - 5 do
  for x = 4, W - 5 do
    if (x + y) % 6 == 0 or (x - y) % 6 == 0 then
      back:drawPixel(x, y, lib.color("v"))
    end
  end
end
for x = 3, W - 4 do
  back:drawPixel(x, 3, lib.color("P"))
  back:drawPixel(x, H - 4, lib.color("P"))
end
for y = 3, H - 4 do
  back:drawPixel(3, y, lib.color("P"))
  back:drawPixel(W - 4, y, lib.color("P"))
end
for _, corner in ipairs({ { 5, 5 }, { W - 6, 5 }, { 5, H - 6 }, { W - 6, H - 6 } }) do
  back:drawPixel(corner[1], corner[2], lib.color("Y"))
end
lib.shade(back, {
  "...#...",
  "..###..",
  ".#W###.",
  "#######",
  ".#####.",
  "..###..",
  "...#...",
}, { ["#"] = "gold" }, W, H)
lib.tag(cards, "back", 3)
cards:saveAs(out .. "/memory-cards.aseprite")

-- ---------------------------------------------------------------------------------------------------------------
-- Sparkle (9x9, 4 frames) shown when a pair is matched.
local SPARKLE = {
  { ".........", ".........", ".........", "....y....", "...yWy...", "....y....", ".........", ".........", "........." },
  { ".........", ".........", "....y....", "....Y....", "..yYWYy..", "....Y....", "....y....", ".........", "........." },
  { "....y....", "....Y....", ".y..Y..y.", "..y.W.y..", "yYYWWWYYy", "..y.W.y..", ".y..Y..y.", "....Y....", "....y...." },
  { ".........", "....y....", ".........", "...y.y...", ".y..W..y.", "...y.y...", ".........", "....y....", "........." },
}
local sparkle = lib.newSprite(9, 9, #SPARKLE)
for i, rows in ipairs(SPARKLE) do
  lib.drawRows(lib.image(sparkle, i), rows, 0, 0)
  sparkle.frames[i].duration = 0.08
end
lib.tag(sparkle, "sparkle", 1, #SPARKLE)
sparkle:saveAs(out .. "/sparkle.aseprite")

lib.writePalette(out .. "/palette.gpl")
print("Memory Flip art written to " .. out)
