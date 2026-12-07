-- Favicon for the games site (16x16): the Hive Mind bee on a dark purple rounded tile, readable on light and
-- dark browser tabs. export.sh writes it as favicon.png (32 px) and apple-touch-icon.png (192 px).
local lib = dofile(app.params.lib)
local out = app.params.out

local icon = lib.newSprite(16, 16, 1)
local image = lib.image(icon, 1)

-- rounded tile: outline ring, deep purple fill, lighter top-left bevel
for y = 0, 15 do
  for x = 0, 15 do
    local corner = (x == 0 or x == 15) and (y == 0 or y == 15)
    if not corner then
      local edge = x == 0 or y == 0 or x == 15 or y == 15
      local bevel = x == 1 or y == 1
      image:drawPixel(x, y, lib.color(edge and "k" or (bevel and "v" or "V")))
    end
  end
end

-- the bee: wings up, striped body shaded like the in-game sprite
lib.drawRows(image, {
  "..kk.kk...",
  ".kWWkWWk..",
  ".kcWkcWk..",
}, 3, 2)
lib.shadeAt(image, {
  ".#k#k##.",
  "##k#k###",
  "##k#k#W#",
  ".#k#k##.",
}, { ["#"] = "yellow" }, 4, 6)

lib.tag(icon, "favicon", 1)
icon:saveAs(out .. "/favicon.aseprite")
print("Favicon written to " .. out)
