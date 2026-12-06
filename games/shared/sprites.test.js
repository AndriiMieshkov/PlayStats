import assert from 'node:assert/strict';
import { it } from 'node:test';
import { PALETTE } from './pixel.js';
import { CARD_ICONS } from './sprites.js';

it('every card icon is a 10×10 grid of known palette keys', () => {
  assert.equal(Object.keys(CARD_ICONS).length, 8, 'Memory Flip needs 8 pairs');
  for (const [name, rows] of Object.entries(CARD_ICONS)) {
    assert.equal(rows.length, 10, `${name} height`);
    rows.forEach((row, y) => {
      assert.equal(row.length, 10, `${name} row ${y} width`);
      for (const key of row) assert.ok(key === '.' || key in PALETTE, `${name}: unknown key "${key}"`);
    });
  }
});
