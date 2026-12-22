import assert from 'node:assert/strict';
import { it } from 'node:test';
import { BEE_WIDTH, crossing, visit } from './paths.js';

const PATHS = {
  crossing: (t, width) => crossing(t, width, { x: 250, speed: 31 }),
  visit: (t, width) => visit(t, width, { speed: 20, reach: 0.68 }),
};

for (const [name, path] of Object.entries(PATHS)) {
  it(`${name}: bees never appear or vanish inside the picture`, () => {
    for (let width = 100; width <= 700; width += 25) {
      let last = path(0, width);
      for (let t = 1 / 30; t < 90; t += 1 / 30) {
        const now = path(t, width);
        const visible = (p) => p.x > -BEE_WIDTH && p.x < width;
        if (visible(now) || visible(last)) {
          assert.ok(Math.abs(now.x - last.x) < 3, `jump from ${last.x} to ${now.x} at width ${width}`);
        }
        last = now;
      }
    }
  });
}

it('visit: stays on its side of the title', () => {
  for (let t = 0; t < 90; t += 0.1) assert.ok(visit(t, 400, { speed: 20, reach: 0.68 }).x >= 400 * 0.68);
});
