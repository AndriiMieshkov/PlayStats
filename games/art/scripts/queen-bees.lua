-- Queen Bees art: a front-facing queen bee with a yellow crown (15x12), plus a "clash" version with a red body
-- shown when two queens break a rule. Writes queen-bees.aseprite into games/art/. Run via ../generate.sh.
local lib = dofile(app.params.lib)
local out = app.params.out

local QUEEN = {
  "....Y.y.Y....",
  "....Y.y.Y....",
  "..cc#####cc..",
  ".cWc#k#k#cWc.",
  ".cc#######cc.",
  "...kkkkkkk...",
  "...#######...",
  "...kkkkkkk...",
  "....#####....",
  ".....#k#.....",
}

local sprite = lib.newSprite(15, 12, 2)
for i, look in ipairs({ { name = "queen", body = "yellow" }, { name = "clash", body = "red" } }) do
  lib.shade(lib.image(sprite, i), QUEEN, { ["#"] = look.body }, 15, 12)
  lib.tag(sprite, look.name, i)
end
sprite:saveAs(out .. "/queen-bees.aseprite")

print("Queen Bees art written to " .. out)
