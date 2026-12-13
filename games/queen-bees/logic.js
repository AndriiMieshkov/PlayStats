// Queen Bees rules: one queen per row, column and flower bed, and no two queens touching (not even diagonally).
// The server generates the boards and checks solutions (backend puzzle/QueenBeesService); this file only helps the
// player see broken rules. Kept free of DOM/canvas code so it can be unit-tested.

export const EMPTY = 0;
export const MARK = 1;   // the player's "no queen here" note
export const QUEEN = 2;

/** Interaction sounds (synthesised, see shared/sound.js). */
export const SOUNDS = ['button', 'queen', 'mark', 'clash', 'solved'];

/** Tapping a cell cycles empty → mark → queen → empty. */
export function nextState(state) {
  return (state + 1) % 3;
}

/**
 * Dragging paints a path. The cell where the drag starts decides what it does: from a mark it erases marks,
 * from anything else it adds marks. Queens are never changed by a drag.
 */
export function dragMode(startState) {
  return startState === MARK ? 'erase' : 'mark';
}

/** A cell's state after the drag passes over it. */
export function paint(state, mode) {
  if (mode === 'erase') return state === MARK ? EMPTY : state;
  return state === EMPTY ? MARK : state;
}

export function createCells(size) {
  return new Array(size * size).fill(EMPTY);
}

/** Cell indexes holding a queen. */
export function queenCells(cells) {
  return cells.flatMap((state, i) => (state === QUEEN ? [i] : []));
}

/**
 * Queens that break a rule: sharing a row, column or flower bed with another queen, or touching one.
 * @param {number[][]} regions flower bed of every cell, as rows
 * @returns {Set<number>} cell indexes
 */
export function clashes(regions, cells) {
  const size = regions.length;
  const queens = queenCells(cells).map((i) => ({ i, row: Math.floor(i / size), col: i % size }));
  const result = new Set();
  for (let a = 0; a < queens.length; a++) {
    for (let b = a + 1; b < queens.length; b++) {
      const p = queens[a];
      const q = queens[b];
      const touching = Math.abs(p.row - q.row) <= 1 && Math.abs(p.col - q.col) <= 1;
      if (p.row === q.row || p.col === q.col || touching || regions[p.row][p.col] === regions[q.row][q.col]) {
        result.add(p.i).add(q.i);
      }
    }
  }
  return result;
}

/**
 * The placement in the API's format (the queen's column in each row) once every row has a queen and no rule is
 * broken; otherwise null.
 */
export function solution(regions, cells) {
  const size = regions.length;
  const queens = queenCells(cells);
  if (queens.length !== size || clashes(regions, cells).size > 0) return null;
  const columns = new Array(size);
  for (const i of queens) columns[Math.floor(i / size)] = i % size;
  return columns;
}

/** Board score shown while playing; the server computes the real one (same formula, its own clock). */
export const BASE_POINTS = [1000, 1500, 2000];
export const PENALTY_PER_SECOND = 5;

export function pointsFor(board, seconds) {
  const base = BASE_POINTS[board - 1];
  return Math.max(base / 4, base - PENALTY_PER_SECOND * Math.floor(seconds));
}
