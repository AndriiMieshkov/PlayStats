import assert from 'node:assert/strict';
import { it } from 'node:test';
import { DEMO_QUEENS, DEMO_REGIONS } from './demo-board.js';
import { QUEEN, clashes, createCells, solution } from './logic.js';

it('the demo board is a valid, solved board', () => {
  const size = DEMO_REGIONS.length;
  const cells = createCells(size);
  DEMO_QUEENS.forEach((col, row) => { cells[row * size + col] = QUEEN; });
  assert.equal(clashes(DEMO_REGIONS, cells).size, 0);
  assert.deepEqual(solution(DEMO_REGIONS, cells), DEMO_QUEENS);
});
