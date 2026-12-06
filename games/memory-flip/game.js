// Memory Flip: find the 8 pairs on a 4×4 board.
// Score = max(200, 5000 − 50 × seconds − 50 × misses), matching the server limits in V5 migration.
import { startSession } from '../shared/playstats-sdk.js';
import { PALETTE, makeSprite, setupPixelCanvas, toCanvasPoint } from '../shared/pixel.js';
import { CARD_ICONS } from '../shared/sprites.js';
import { describeResult, mountAccount, mountLeaderboard, mountServerStatus } from '../shared/ui.js';

const GAME = 'memory-flip';
const W = 144;
const H = 192;
const COLS = 4;
const ROWS = 4;
const CARD_W = 30;
const CARD_H = 38;
const GAP = 4;
const LEFT = (W - (COLS * CARD_W + (COLS - 1) * GAP)) / 2;
const TOP = (H - (ROWS * CARD_H + (ROWS - 1) * GAP)) / 2;
const FLIP_SPEED = 7;        // flip progress per second (≈140 ms per flip)
const MISMATCH_DELAY_MS = 700;
const PAIRS = Object.keys(CARD_ICONS).length;

const canvas = document.getElementById('game');
const ctx = setupPixelCanvas(canvas, W, H);
const el = (id) => document.getElementById(id);
const leaderboard = mountLeaderboard(el('leaderboard'), GAME);
mountAccount(el('account'));
mountServerStatus(el('server-status'));

// ---------- pre-rendered card images ----------

function cardCanvas(draw) {
  const card = document.createElement('canvas');
  card.width = CARD_W;
  card.height = CARD_H;
  const c = card.getContext('2d');
  c.imageSmoothingEnabled = false;
  draw(c);
  return card;
}

function frame(c, fill, edge, light, dark) {
  c.fillStyle = edge;
  c.fillRect(0, 0, CARD_W, CARD_H);
  c.fillStyle = fill;
  c.fillRect(1, 1, CARD_W - 2, CARD_H - 2);
  c.fillStyle = light;
  c.fillRect(1, 1, CARD_W - 2, 1);
  c.fillRect(1, 1, 1, CARD_H - 2);
  c.fillStyle = dark;
  c.fillRect(1, CARD_H - 2, CARD_W - 2, 1);
  c.fillRect(CARD_W - 2, 1, 1, CARD_H - 2);
}

const CARD_BACK = cardCanvas((c) => {
  frame(c, PALETTE.P, PALETTE.k, PALETTE.p, '#4a2275');
  // Diamond lattice
  c.fillStyle = PALETTE.p;
  for (let y = 4; y < CARD_H - 4; y += 6) {
    for (let x = 4 + ((y / 6) % 2) * 3; x < CARD_W - 4; x += 6) {
      c.fillRect(x, y, 1, 1);
      c.fillRect(x - 1, y + 1, 3, 1);
      c.fillRect(x, y + 2, 1, 1);
    }
  }
  c.fillStyle = PALETTE.y;
  c.fillRect(CARD_W / 2 - 1, CARD_H / 2 - 1, 2, 2);
});

function cardFace(iconRows, matched) {
  const icon = makeSprite(iconRows);
  return cardCanvas((c) => {
    frame(c, matched ? '#d9f5dc' : PALETTE.w, matched ? PALETTE.G : PALETTE.k, '#ffffff', PALETTE.s);
    c.drawImage(icon, (CARD_W - 20) / 2, (CARD_H - 20) / 2, 20, 20); // 2× scale
  });
}

const FACES = {};
const MATCHED_FACES = {};
for (const [name, rows] of Object.entries(CARD_ICONS)) {
  FACES[name] = cardFace(rows, false);
  MATCHED_FACES[name] = cardFace(rows, true);
}

// ---------- game state ----------

let state;      // 'ready' | 'playing' | 'over'
let cards;      // { icon, x, y, flip (0 back … 1 face), faceUp, matched }
let picked;     // indexes of face-up unmatched cards (0–2)
let busy;       // waiting to flip a mismatch back
let pairs;
let misses;
let startedAt;
let session;

function shuffle(items) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function deal() {
  const icons = shuffle([...Object.keys(CARD_ICONS), ...Object.keys(CARD_ICONS)]);
  cards = icons.map((icon, i) => ({
    icon,
    x: LEFT + (i % COLS) * (CARD_W + GAP),
    y: TOP + Math.floor(i / COLS) * (CARD_H + GAP),
    flip: 0,
    faceUp: false,
    matched: false,
  }));
  picked = [];
  busy = false;
  pairs = 0;
  misses = 0;
  startedAt = null;
  updateHud();
}

function elapsedSeconds() {
  return startedAt === null ? 0 : (performance.now() - startedAt) / 1000;
}

function score() {
  return Math.max(200, Math.round(5000 - 50 * elapsedSeconds() - 50 * misses));
}

function updateHud() {
  el('time').textContent = Math.floor(elapsedSeconds());
  el('pairs').textContent = pairs;
  el('misses').textContent = misses;
}

function cardAt(point) {
  return cards.findIndex((c) =>
    point.x >= c.x && point.x < c.x + CARD_W && point.y >= c.y && point.y < c.y + CARD_H);
}

function pick(index) {
  const card = cards[index];
  if (state !== 'playing' || busy || index < 0 || card.faceUp) return;

  if (startedAt === null) {
    // The clock and the analytics session start on the first flip
    startedAt = performance.now();
    session = startSession(GAME);
  }
  card.faceUp = true;
  picked.push(index);
  if (picked.length < 2) return;

  const [a, b] = picked.map((i) => cards[i]);
  picked = [];
  if (a.icon === b.icon) {
    a.matched = b.matched = true;
    pairs += 1;
    session.progress(pairs);
    if (pairs === PAIRS) gameOver();
  } else {
    misses += 1;
    busy = true;
    setTimeout(() => {
      a.faceUp = b.faceUp = false;
      busy = false;
    }, MISMATCH_DELAY_MS);
  }
  updateHud();
}

// ---------- game flow ----------

function start() {
  deal();
  state = 'playing';
  el('overlay').hidden = true;
}

async function gameOver() {
  state = 'over';
  const finalScore = score();
  const seconds = elapsedSeconds().toFixed(1);
  updateHud();
  el('overlay-title').textContent = 'All pairs found!';
  el('overlay-text').textContent = `${seconds}s, ${misses} misses`;
  el('overlay-score').hidden = false;
  el('overlay-score').textContent = finalScore;
  el('overlay-result').textContent = 'Saving…';
  el('play').textContent = 'Play again';
  el('play').disabled = true;
  setTimeout(() => { el('overlay').hidden = false; }, 700);

  const result = await session.finish(finalScore);
  el('overlay-result').textContent = describeResult(result);
  el('play').disabled = false;
  if (result.saved) leaderboard.refresh();
}

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  pick(cardAt(toCanvasPoint(canvas, event)));
});
el('play').addEventListener('click', start);
window.addEventListener('pagehide', () => {
  if (session?.active) session.quit();
});

// ---------- draw ----------

function drawCard(card) {
  // Flip by squashing horizontally: back shrinks to 0, then the face grows back
  const showFace = card.flip >= 0.5;
  const scale = Math.abs(card.flip * 2 - 1);
  const w = Math.max(1, Math.round(CARD_W * scale));
  const image = showFace ? (card.matched ? MATCHED_FACES : FACES)[card.icon] : CARD_BACK;
  ctx.drawImage(image, Math.round(card.x + (CARD_W - w) / 2), card.y, w, CARD_H);
}

function drawTable() {
  ctx.fillStyle = '#1f3a2e';
  ctx.fillRect(0, 0, W, H);
  // Felt texture
  ctx.fillStyle = '#244436';
  for (let y = 0; y < H; y += 4) {
    for (let x = (y / 4) % 2 ? 2 : 0; x < W; x += 4) ctx.fillRect(x, y, 1, 1);
  }
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (const card of cards) {
    const target = card.faceUp ? 1 : 0;
    card.flip += Math.sign(target - card.flip) * Math.min(Math.abs(target - card.flip), FLIP_SPEED * dt);
  }
  if (state === 'playing') updateHud();
  drawTable();
  cards.forEach(drawCard);
  requestAnimationFrame(loop);
}

deal();
state = 'ready';
requestAnimationFrame(loop);
