// Draws hive boxes of any width from the sprite sheet: two 4 px ends and a 16 px middle that repeats.
import { createOffscreen } from '../shared/pixel.js';

export const BOX_H = 12;
const COLOURS = ['cyan', 'green', 'yellow', 'orange', 'red', 'purple', 'blue'];
const END = 4;
const MIDDLE = 16;

export function createBoxes(atlas) {
  const cache = new Map();

  function build(colour, w, sawn) {
    const { canvas, ctx } = createOffscreen(w, BOX_H);
    const frame = `stack-boxes/${colour}-0`;
    const part = (x, width, from) => { // copies `width` px of the sprite, starting at `from`, to x
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, 0, width, BOX_H);
      ctx.clip();
      atlas.draw(ctx, frame, x - from, 0);
      ctx.restore();
    };
    for (let x = END; x < w - END; x += MIDDLE) part(x, Math.min(MIDDLE, w - END - x), END);
    part(0, Math.min(END, w), 0);
    if (w > END) part(w - END, END, END + MIDDLE);
    if (sawn === 'left') atlas.draw(ctx, 'stack-boxes/sawn-left-0', 0, 0);
    if (sawn === 'right') atlas.draw(ctx, 'stack-boxes/sawn-right-0', w - 24, 0);
    return canvas;
  }

  /** Draws box number `index` of the tower (its colour follows from that); `sawn` is the side that was cut, if any. */
  return function drawBox(ctx, x, y, width, index, sawn = null) {
    const w = Math.max(1, Math.round(width));
    const colour = COLOURS[index % COLOURS.length];
    const key = `${colour}-${w}-${sawn}`;
    if (!cache.has(key)) cache.set(key, build(colour, w, sawn));
    ctx.drawImage(cache.get(key), Math.round(x), Math.round(y));
  };
}
