// Queen Bees: 3 server-generated boards per run. The server issues each board, checks and times the solution and
// computes the score; this page draws the board and handles taps. Rules for highlighting live in logic.js.
import { loadAtlas } from '../shared/assets.js';
import { createGamePage } from '../shared/game-page.js';
import { setupPixelCanvas, spot, toCanvasPoint } from '../shared/pixel.js';
import { DEMO_QUEENS, DEMO_REGIONS } from './demo-board.js';
import {
  MARK, QUEEN, SOUNDS, clashes, createCells, dragMode, nextState, paint, pointsFor, solution,
} from './logic.js';

const GAME = 'queen-bees';
const W = 144;
const H = 144;
const BOARDS = 3;
const NEXT_BOARD_DELAY_MS = 900; // time to enjoy a solved board before the next one
const LAND_MS = 130;              // a queen drops onto her cell
const GROW_MS = 45;               // a new board grows diagonal by diagonal
const DEMO_STEP_MS = 700;
const DEMO_LOOP = 11;             // steps before the demo board starts over
const QUEEN_W = 15;
const QUEEN_H = 12;

// Flower beds: [fill, flower dots], all from the shared palette (games/art/palette.gpl)
const BEDS = [
  ['#ffb35c', '#f5862e'], // orange
  ['#a8f29a', '#5ad36a'], // green
  ['#b3f4ff', '#5fd8f0'], // cyan
  ['#d9a3ff', '#b065e8'], // purple
  ['#fff07a', '#ffd23f'], // yellow
  ['#ff7b7b', '#e8434f'], // red
  ['#6b97ff', '#3a5fd6'], // blue
  ['#c88a5a', '#9a5b34'], // brown
];
const OUTLINE = '#1a1423';
const GRID = 'rgba(26, 20, 35, 0.25)';
const CURSOR = '#ffffff';

const canvas = document.getElementById('game');
const ctx = setupPixelCanvas(canvas, W, H);
const page = createGamePage(GAME, { sounds: SOUNDS });
const { el, sfx, reducedMotion } = page;

let atlas;

// ---------- game state ----------

let state = 'demo';  // 'demo' | 'loading' | 'playing' | 'checking' | 'solved' | 'over'
let session;
let board;           // 1…3
let regions;         // flower bed of every cell, as rows (from the server)
let cells;           // EMPTY | MARK | QUEEN per cell
let size;
let boardShownAt;    // performance.now() when the board appeared (the server keeps the real clock)
let total;           // points of the solved boards, as confirmed by the server
let times;           // server-measured seconds per solved board
let cursor = null;   // keyboard cursor cell, shown once the keyboard is used
let solvedAt = 0;
let landedAt = [];   // per cell: when its queen was placed
let demoStart = 0;

function layout() {
  const cell = Math.floor((W - 8) / size);
  return { cell, left: Math.floor((W - cell * size) / 2), top: Math.floor((H - cell * size) / 2) };
}

function cellAt(point) {
  if (!regions) return -1;
  const { cell, left, top } = layout();
  const col = Math.floor((point.x - left) / cell);
  const row = Math.floor((point.y - top) / cell);
  return row >= 0 && row < size && col >= 0 && col < size ? row * size + col : -1;
}

function boardSeconds() {
  return state === 'playing' || state === 'checking' ? (performance.now() - boardShownAt) / 1000 : 0;
}

function updateHud() {
  el('board').textContent = board ?? 1;
  el('time').textContent = Math.floor(boardSeconds());
  el('score').textContent = total ?? 0;
}

function setStatus(text) {
  el('status').textContent = text;
}

// ---------- game flow ----------

function start() {
  sfx.play('button');
  page.hideOverlay();
  session = page.startSession();
  total = 0;
  times = [];
  loadBoard(1);
}

async function loadBoard(n) {
  state = 'loading';
  board = n;
  regions = null;
  setStatus(`Growing board ${n}…`);
  updateHud();
  try {
    const issued = await session.board(n);
    regions = issued.regions;
    size = issued.size;
    cells = createCells(size);
    landedAt = [];
    cursor = cursor === null ? null : 0;
    boardShownAt = performance.now();
    state = 'playing';
    setStatus(`Board ${n}: ${size}×${size}, worth up to ${pointsFor(n, 0)} points`);
  } catch (error) {
    showProblem(error.status === 0 ? 'The server is not answering. Try again in a minute.' : error.detail);
  }
}

/** Ends the run without a score (server unreachable or refused the board). */
function showProblem(text) {
  session.quit();
  setStatus('');
  startDemo();
  el('overlay-title').textContent = 'Board not available';
  el('overlay-text').textContent = text;
  el('overlay-score').hidden = true;
  el('overlay-result').textContent = '';
  el('play').textContent = 'Try again';
  el('overlay').hidden = false;
}

/** Behind the start card a small board solves itself, one queen and her marks at a time. */
function startDemo() {
  state = 'demo';
  regions = DEMO_REGIONS;
  size = regions.length;
  cells = createCells(size);
  landedAt = [];
  cursor = null;
  demoStart = performance.now();
  boardShownAt = demoStart;
}

function playDemo(now) {
  const step = reducedMotion.matches ? size : Math.floor((now - demoStart) / DEMO_STEP_MS);
  if (step >= DEMO_LOOP) {
    startDemo();
    return;
  }
  for (let row = 0; row < Math.min(step, size); row++) {
    const queen = row * size + DEMO_QUEENS[row];
    if (cells[queen] === QUEEN) continue;
    for (let col = 0; col < size; col++) cells[row * size + col] = MARK;
    cells[queen] = QUEEN;
    landedAt[queen] = now;
    solvedAt = now + LAND_MS; // the hop starts when the last queen has landed
  }
}

function toggle(i) {
  if (state !== 'playing' || i < 0) return;
  cells[i] = nextState(cells[i]);
  landedAt[i] = performance.now();
  if (cells[i] === MARK) sfx.play('mark');
  if (cells[i] === QUEEN) sfx.play(clashes(regions, cells).has(i) ? 'clash' : 'queen');
  checkSolved();
}

/** A drag passing over cell i: adds or erases a mark (see dragMode in logic.js). */
function paintCell(i, mode) {
  if (state !== 'playing' || i < 0) return;
  const painted = paint(cells[i], mode);
  if (painted === cells[i]) return;
  cells[i] = painted;
  sfx.play('mark');
}

async function checkSolved() {
  const queens = solution(regions, cells);
  if (!queens) return;
  state = 'checking';
  setStatus('Checking…');
  try {
    const result = await session.solveBoard(board, queens);
    state = 'solved';
    solvedAt = performance.now();
    total = result.totalPoints;
    times.push(Math.round(result.timeMs / 1000));
    sfx.play('solved');
    session.progress(board);
    setStatus(`Board ${board} solved: +${result.points} points`);
    updateHud();
    if (result.runComplete) gameOver();
    else setTimeout(() => loadBoard(board + 1), NEXT_BOARD_DELAY_MS);
  } catch (error) {
    // Board stays as it is: moving any piece retries
    state = 'playing';
    setStatus(error.status === 0 ? 'Could not reach the server. Move a queen to try again.' : error.detail);
  }
}

function gameOver() {
  state = 'over';
  page.finish({
    score: total,
    title: 'All boards solved!',
    text: `Times: ${times.map((s) => `${s}s`).join(' · ')}`,
    delayMs: NEXT_BOARD_DELAY_MS,
  });
}

// ---------- input: tap cycles a cell; a drag marks the cells it passes, or erases marks if it starts on one ----------

let drag = null; // { from, mode: null until the pointer leaves the first cell }

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  const i = cellAt(toCanvasPoint(canvas, event));
  if (i < 0) return;
  cursor = null;
  drag = { from: i, mode: null };
  canvas.setPointerCapture(event.pointerId);
});

canvas.addEventListener('pointermove', (event) => {
  if (!drag) return;
  const i = cellAt(toCanvasPoint(canvas, event));
  if (i < 0 || (i === drag.from && !drag.mode)) return;
  if (!drag.mode) {
    drag.mode = dragMode(cells[drag.from]);
    paintCell(drag.from, drag.mode);
  }
  paintCell(i, drag.mode);
});

canvas.addEventListener('pointerup', () => {
  if (drag && !drag.mode) toggle(drag.from);
  drag = null;
});
canvas.addEventListener('pointercancel', () => {
  drag = null;
});

const MOVES = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

document.addEventListener('keydown', (event) => {
  if (state !== 'playing' || event.target.closest('input, button, a, textarea')) return;
  if (event.key in MOVES) {
    event.preventDefault();
    if (cursor === null) {
      cursor = 0;
      return;
    }
    const [dr, dc] = MOVES[event.key];
    const row = Math.min(size - 1, Math.max(0, Math.floor(cursor / size) + dr));
    const col = Math.min(size - 1, Math.max(0, (cursor % size) + dc));
    cursor = row * size + col;
  } else if ((event.key === ' ' || event.key === 'Enter') && cursor !== null) {
    event.preventDefault();
    toggle(cursor);
  }
});

el('play').addEventListener('click', start);

// ---------- draw ----------

function drawMessage(text) {
  ctx.fillStyle = '#e8dcc4';
  ctx.font = '8px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(text, W / 2, H / 2);
}

function drawBoard(now) {
  const { cell, left, top } = layout();
  const bed = (row, col) => regions[row][col];
  const growing = reducedMotion.matches ? Infinity : (now - boardShownAt) / GROW_MS;
  if (growing < size * 2) { // only the diagonals that have grown so far
    ctx.beginPath();
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) if (row + col < growing) ctx.rect(left + col * cell, top + row * cell, cell, cell);
    }
    ctx.clip();
  }

  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const [fill, dots] = BEDS[bed(row, col) % BEDS.length];
      const x = left + col * cell;
      const y = top + row * cell;
      ctx.fillStyle = fill;
      ctx.fillRect(x, y, cell, cell);
      // Two tiny flowers per cell, so beds read as beds even without colour
      ctx.fillStyle = dots;
      ctx.fillRect(x + 2, y + 2, 2, 2);
      ctx.fillRect(x + cell - 5, y + cell - 6, 2, 2);
    }
  }

  // Thin grid inside beds, thick lines between beds
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const x = left + col * cell;
      const y = top + row * cell;
      if (col < size - 1) {
        const border = bed(row, col) !== bed(row, col + 1);
        ctx.fillStyle = border ? OUTLINE : GRID;
        ctx.fillRect(x + cell - (border ? 1 : 0), y, border ? 2 : 1, cell);
      }
      if (row < size - 1) {
        const border = bed(row, col) !== bed(row + 1, col);
        ctx.fillStyle = border ? OUTLINE : GRID;
        ctx.fillRect(x, y + cell - (border ? 1 : 0), cell, border ? 2 : 1);
      }
    }
  }
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2;
  ctx.strokeRect(left - 1, top - 1, cell * size + 2, cell * size + 2);

  const clashing = clashes(regions, cells);
  const solved = state === 'solved' || state === 'over' || (state === 'demo' && solution(regions, cells));
  cells.forEach((value, i) => {
    const x = left + (i % size) * cell;
    const y = top + Math.floor(i / size) * cell;
    if (value === MARK) drawMark(x + Math.floor(cell / 2), y + Math.floor(cell / 2));
    if (value === QUEEN) {
      const sinceLanding = reducedMotion.matches ? 1 : Math.min(1, (now - (landedAt[i] ?? 0)) / LAND_MS);
      // When the board is solved the queens hop one after another
      const turn = solved ? Math.min(1, Math.max(0, (now - solvedAt - Math.floor(i / size) * 60) / 300)) : 0;
      const hop = Math.round((1 - sinceLanding) * 6 + Math.sin(turn * Math.PI) * 4);
      const frame = clashing.has(i) ? 'queen-bees/clash-0' : 'queen-bees/queen-0';
      atlas.draw(ctx, frame, x + Math.floor((cell - QUEEN_W) / 2), y + Math.floor((cell - QUEEN_H) / 2) - hop);
    }
  });

  if (cursor !== null && state === 'playing') {
    ctx.strokeStyle = CURSOR;
    ctx.lineWidth = 1;
    ctx.strokeRect(left + (cursor % size) * cell + 1.5, top + Math.floor(cursor / size) * cell + 1.5, cell - 3, cell - 3);
  }
}

/** A small 5×5 cross. */
function drawMark(cx, cy) {
  ctx.fillStyle = OUTLINE;
  for (let d = -2; d <= 2; d++) {
    ctx.fillRect(cx + d, cy + d, 1, 1);
    ctx.fillRect(cx + d, cy - d, 1, 1);
  }
}

function loop(now) {
  ctx.fillStyle = '#16232f';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#2f6153';
  for (let i = 0; i < 36; i++) ctx.fillRect(Math.floor(spot(i, 7) * W), Math.floor(spot(i, 8) * H), 1, 1);
  if (state === 'demo') playDemo(now);
  if (regions) {
    ctx.save();
    drawBoard(now);
    ctx.restore();
  }
  else if (state === 'loading') drawMessage('Growing…');
  if (state === 'playing') updateHud();
  requestAnimationFrame(loop);
}

loadAtlas(GAME)
  .then((loaded) => {
    atlas = loaded;
    startDemo();
    requestAnimationFrame(loop);
  })
  .catch(() => page.showError('Could not load the game art. Please reload the page.'));
