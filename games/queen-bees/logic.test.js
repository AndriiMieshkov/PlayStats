import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  EMPTY, MARK, QUEEN, clashes, createCells, dragMode, nextState, paint, pointsFor, queenCells, solution,
} from './logic.js';

// 4×4 board whose only solution is columns 1, 3, 0, 2 (same board as the backend's QueensPuzzleTest)
const REGIONS = [
  [0, 0, 0, 1],
  [0, 1, 1, 1],
  [2, 2, 3, 3],
  [2, 2, 3, 3],
];

function withQueens(...cells) {
  const board = createCells(4);
  for (const i of cells) board[i] = QUEEN;
  return board;
}

describe('cells', () => {
  it('cycle empty → mark → queen → empty', () => {
    assert.equal(nextState(EMPTY), MARK);
    assert.equal(nextState(MARK), QUEEN);
    assert.equal(nextState(QUEEN), EMPTY);
  });

  it('marks are not queens', () => {
    const board = withQueens(1);
    board[5] = MARK;
    assert.deepEqual(queenCells(board), [1]);
  });
});

describe('dragging', () => {
  it('starting on a mark erases marks, anywhere else adds them', () => {
    assert.equal(dragMode(MARK), 'erase');
    assert.equal(dragMode(EMPTY), 'mark');
    assert.equal(dragMode(QUEEN), 'mark');
  });

  it('only ever touches marks and empty cells, never queens', () => {
    assert.deepEqual([EMPTY, MARK, QUEEN].map((s) => paint(s, 'mark')), [MARK, MARK, QUEEN]);
    assert.deepEqual([EMPTY, MARK, QUEEN].map((s) => paint(s, 'erase')), [EMPTY, EMPTY, QUEEN]);
  });
});

describe('clashes', () => {
  it('flags queens sharing a row, column or flower bed', () => {
    assert.deepEqual([...clashes(REGIONS, withQueens(0, 3))].sort(), [0, 3], 'same row');
    assert.deepEqual([...clashes(REGIONS, withQueens(0, 8))].sort((a, b) => a - b), [0, 8], 'same column');
    assert.deepEqual([...clashes(REGIONS, withQueens(2, 4))].sort((a, b) => a - b), [2, 4], 'same bed');
  });

  it('flags touching queens, diagonals included', () => {
    assert.deepEqual([...clashes(REGIONS, withQueens(10, 15))].sort((a, b) => a - b), [10, 15]);
  });

  it('leaves queens that follow the rules alone', () => {
    assert.equal(clashes(REGIONS, withQueens(1, 7, 8)).size, 0);
  });
});

describe('solution', () => {
  it('gives the queen column per row once the board is complete and valid', () => {
    assert.deepEqual(solution(REGIONS, withQueens(1, 7, 8, 14)), [1, 3, 0, 2]);
  });

  it('is null while incomplete or breaking a rule', () => {
    assert.equal(solution(REGIONS, withQueens(1, 7, 8)), null);
    // (2, 0, 3, 1): one queen per row and column, none touching, but two in bed 0
    assert.equal(solution(REGIONS, withQueens(2, 4, 11, 13)), null);
  });
});

describe('pointsFor', () => {
  it('matches the server formula: base minus 5 per second, at least a quarter', () => {
    assert.equal(pointsFor(1, 60.9), 700);
    assert.equal(pointsFor(3, 100), 1500);
    assert.equal(pointsFor(1, 3600), 250);
    assert.equal(pointsFor(2, 0), 1500);
  });
});
