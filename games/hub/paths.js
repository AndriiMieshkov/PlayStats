// Flight paths for the garden scene. A sprite may only jump to a new place while it is off screen
// (paths.test.js checks this for every screen width).
export const BEE_WIDTH = 24;
const MARGIN = BEE_WIDTH + 6;

export const wrap = (value, size) => ((value % size) + size) % size;

/** Left to right across the whole picture, starting and ending outside it. */
export function crossing(t, width, { x, speed }) {
  return { x: wrap(x + t * speed, width + 2 * MARGIN) - MARGIN, left: false };
}

/** In from the right edge, a turn at `reach` (share of the width), and back out the same way. */
export function visit(t, width, { speed, reach }) {
  const outside = width + MARGIN;
  const length = outside - width * reach;
  const way = wrap(t * speed, 2 * length);
  const inbound = way < length;
  return { x: inbound ? outside - way : width * reach + way - length, left: inbound };
}
