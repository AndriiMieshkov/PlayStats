-- PlayStats logo mark (16x16): a honeycomb cell holding a rising bar chart. It is the favicon of both sites
-- (export.sh writes favicon.png and apple-touch-icon.png) and is also written as crisp SVG for the page headers.
local lib = dofile(app.params.lib)
local out = app.params.out

local sprite = lib.newSprite(16, 16, 1)
local image = lib.image(sprite, 1)
local FULL = "##############"
lib.shadeAt(image, {
  "......##......", "....######....", "..##########..",
  FULL, FULL, FULL, FULL, FULL, FULL, FULL, FULL,
  "..##########..", "....######....", "......##......",
}, { ["#"] = "yellow" }, 1, 1)
lib.drawRows(image, {
  "......kk",
  "......kk",
  "...kk.kk",
  "...kk.kk",
  "kk.kk.kk",
  "kk.kk.kk",
  "kk.kk.kk",
}, 4, 5)
lib.tag(sprite, "favicon", 1)
sprite:saveAs(out .. "/favicon.aseprite")

-- SVG: one <rect> per horizontal run of equal pixels
local rects = {}
for y = 0, 15 do
  local x = 0
  while x < 16 do
    local c = image:getPixel(x, y)
    local run = 1
    while x + run < 16 and image:getPixel(x + run, y) == c do run = run + 1 end
    if app.pixelColor.rgbaA(c) > 0 then
      rects[#rects + 1] = string.format('<rect x="%d" y="%d" width="%d" height="1" fill="#%02x%02x%02x"/>', x, y, run,
        app.pixelColor.rgbaR(c), app.pixelColor.rgbaG(c), app.pixelColor.rgbaB(c))
    end
    x = x + run
  end
end
local svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">'
  .. table.concat(rects) .. "</svg>\n"
for _, path in ipairs({ "/../assets/logo.svg", "/../../dashboard/public/favicon.svg" }) do
  local file = assert(io.open(out .. path, "w"))
  file:write(svg)
  file:close()
end
print("Logo written to " .. out)
