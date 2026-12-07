// Stack Tower rules, kept free of DOM/canvas code so they can be unit-tested.

export const PERFECT_TOLERANCE = 2; // px of misalignment that still counts as perfect
export const COMBO_FOR_GROWTH = 3;  // every 3rd perfect drop in a row widens the block
export const GROWTH = 4;            // px added on growth

/** Interaction sounds (synthesised, see shared/sound.js). combo-N plays for the Nth perfect drop in a row. */
export const SOUNDS = ['button', 'place', 'combo-1', 'combo-2', 'combo-3', 'combo-4', 'miss'];

/** Sound for a successful drop: a rising chime for consecutive perfects, a thud otherwise. */
export function dropSound(perfect, combo) {
  return perfect ? `combo-${Math.min(Math.max(combo, 1), 4)}` : 'place';
}

/** Horizontal speed of the sliding block (px/s) for the current score. */
export function speedFor(score) {
  return Math.min(45 + score * 3, 130);
}

/**
 * Drops the sliding block onto the top of the tower.
 *
 * @param {{x:number, w:number}} top    current top block
 * @param {{x:number, w:number}} mover  sliding block at the moment of the drop
 * @param {number} combo                perfect drops in a row so far
 * @param {{maxWidth:number, areaWidth:number}} limits
 * @returns {{placed: {x:number, w:number} | null, offcut: {x:number, w:number} | null, combo: number, perfect: boolean}}
 *   placed is null when the block missed the tower entirely (game over)
 */
export function dropBlock(top, mover, combo, { maxWidth, areaWidth }) {
  const left = Math.max(mover.x, top.x);
  const right = Math.min(mover.x + mover.w, top.x + top.w);

  if (right - left <= 0) {
    return { placed: null, offcut: { x: mover.x, w: mover.w }, combo: 0, perfect: false };
  }

  if (Math.abs(mover.x - top.x) <= PERFECT_TOLERANCE) {
    const newCombo = combo + 1;
    let { x, w } = top;
    if (newCombo % COMBO_FOR_GROWTH === 0 && w < maxWidth) {
      w = Math.min(maxWidth, w + GROWTH);
      x = Math.max(0, Math.min(areaWidth - w, x - GROWTH / 2));
    }
    return { placed: { x, w }, offcut: null, combo: newCombo, perfect: true };
  }

  // The part hanging over the edge is cut off
  const placed = { x: left, w: right - left };
  const offcut = { x: mover.x < top.x ? mover.x : right, w: mover.w - placed.w };
  return { placed, offcut, combo: 0, perfect: false };
}
