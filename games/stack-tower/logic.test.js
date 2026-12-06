import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dropBlock, speedFor } from './logic.js';

const limits = { maxWidth: 64, areaWidth: 144 };
const top = { x: 40, w: 64 };

describe('dropBlock', () => {
  it('cuts the overhang on the right', () => {
    const result = dropBlock(top, { x: 50, w: 64 }, 0, limits);
    assert.deepEqual(result.placed, { x: 50, w: 54 });
    assert.deepEqual(result.offcut, { x: 104, w: 10 });
    assert.equal(result.perfect, false);
  });

  it('cuts the overhang on the left', () => {
    const result = dropBlock(top, { x: 30, w: 64 }, 0, limits);
    assert.deepEqual(result.placed, { x: 40, w: 54 });
    assert.deepEqual(result.offcut, { x: 30, w: 10 });
  });

  it('ends the game when the block misses the tower', () => {
    const result = dropBlock(top, { x: 104, w: 64 }, 2, limits);
    assert.equal(result.placed, null);
    assert.deepEqual(result.offcut, { x: 104, w: 64 });
    assert.equal(result.combo, 0);
  });

  it('snaps a nearly aligned drop and counts the combo', () => {
    const result = dropBlock(top, { x: 42, w: 64 }, 0, limits);
    assert.equal(result.perfect, true);
    assert.deepEqual(result.placed, top);
    assert.equal(result.offcut, null);
    assert.equal(result.combo, 1);
  });

  it('resets the combo after an imperfect drop', () => {
    assert.equal(dropBlock(top, { x: 50, w: 64 }, 2, limits).combo, 0);
  });

  it('grows the block on every third perfect drop, up to the max width', () => {
    const narrow = { x: 50, w: 30 };
    const grown = dropBlock(narrow, { x: 50, w: 30 }, 2, limits);
    assert.deepEqual(grown.placed, { x: 48, w: 34 });

    const full = dropBlock(top, { x: 40, w: 64 }, 2, limits);
    assert.deepEqual(full.placed, top, 'already at max width');
  });

  it('keeps a grown block inside the play area', () => {
    const atEdge = { x: 0, w: 30 };
    assert.deepEqual(dropBlock(atEdge, { x: 0, w: 30 }, 2, limits).placed, { x: 0, w: 34 });
  });
});

describe('speedFor', () => {
  it('speeds up with the score and caps', () => {
    assert.equal(speedFor(0), 45);
    assert.equal(speedFor(10), 75);
    assert.equal(speedFor(1000), 130);
  });
});
