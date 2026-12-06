// Stack Tower: drop sliding blocks onto the tower. Overhangs are cut off; perfect drops keep the width
// and every 3rd perfect in a row grows it back. Score = blocks placed.
import { startSession } from '../shared/playstats-sdk.js';
import { setupPixelCanvas } from '../shared/pixel.js';
import { describeResult, mountAccount, mountLeaderboard, mountServerStatus } from '../shared/ui.js';

const GAME = 'stack-tower';
const W = 144;
const H = 256;
const GROUND_Y = H - 16;      // screen y of the ground line when the camera is at 0
const BLOCK_H = 8;
const START_WIDTH = 64;
const PERFECT_TOLERANCE = 2;  // px of misalignment that still counts as perfect
const DROP_COOLDOWN_MS = 250; // also keeps the score rate under the server's 5 points/s limit
const PROGRESS_EVERY = 5;     // analytics "progress" step every 5 blocks
const GRAVITY = 420;          // px/s² for falling offcuts

const canvas = document.getElementById('game');
const ctx = setupPixelCanvas(canvas, W, H);
const el = (id) => document.getElementById(id);
const leaderboard = mountLeaderboard(el('leaderboard'), GAME);
mountAccount(el('account'));
mountServerStatus(el('server-status'));

let state;   // 'ready' | 'playing' | 'over'
let tower;   // placed blocks, bottom first: { x, w, hue }
let mover;   // sliding block: { x, w, hue, dir, spawnedAt }
let offcuts; // falling pieces: { x, y, w, hue, vy }
let camera;  // how far the view has scrolled up, in px
let combo;
let flashUntil;
let session;
let overlayShownAt = 0;

function blockColor(hue, lightness) {
  return `hsl(${hue} 70% ${lightness}%)`;
}

function hueFor(index) {
  return (200 + index * 14) % 360;
}

function reset() {
  tower = [{ x: (W - START_WIDTH) / 2, w: START_WIDTH, hue: hueFor(0) }];
  offcuts = [];
  camera = 0;
  combo = 0;
  flashUntil = 0;
  spawnMover();
  updateHud();
}

function score() {
  return tower.length - 1;
}

function spawnMover() {
  const top = tower[tower.length - 1];
  const fromLeft = tower.length % 2 === 0;
  mover = {
    x: fromLeft ? 0 : W - top.w,
    w: top.w,
    hue: hueFor(tower.length),
    dir: fromLeft ? 1 : -1,
    spawnedAt: performance.now(),
  };
}

function speed() {
  return Math.min(45 + score() * 3, 130); // px/s
}

/** Screen y of the top edge of the block at tower index i. */
function screenY(i) {
  return GROUND_Y - (i + 1) * BLOCK_H + camera;
}

function drop() {
  if (performance.now() - mover.spawnedAt < DROP_COOLDOWN_MS) return;
  const top = tower[tower.length - 1];
  const left = Math.max(mover.x, top.x);
  const right = Math.min(mover.x + mover.w, top.x + top.w);
  const y = screenY(tower.length) - camera;

  if (right - left <= 0) {
    offcuts.push({ x: mover.x, y, w: mover.w, hue: mover.hue, vy: 0 });
    gameOver();
    return;
  }

  let placed;
  if (Math.abs(mover.x - top.x) <= PERFECT_TOLERANCE) {
    combo += 1;
    let w = top.w;
    let x = top.x;
    if (combo % 3 === 0 && w < START_WIDTH) {
      w = Math.min(START_WIDTH, w + 4);
      x = Math.max(0, Math.min(W - w, x - 2));
    }
    placed = { x, w, hue: mover.hue };
    flashUntil = performance.now() + 180;
  } else {
    combo = 0;
    placed = { x: left, w: right - left, hue: mover.hue };
    // The part hanging over the edge falls off
    const cutX = mover.x < top.x ? mover.x : right;
    offcuts.push({ x: cutX, y, w: mover.w - placed.w, hue: mover.hue, vy: 0 });
  }

  tower.push(placed);
  if (score() % PROGRESS_EVERY === 0) session.progress(score() / PROGRESS_EVERY);
  spawnMover();
  updateHud();
}

function updateHud() {
  el('score').textContent = score();
  el('combo').textContent = combo >= 2 ? `Perfect x${combo}` : '';
}

// ---------- game flow ----------

function start() {
  reset();
  state = 'playing';
  session = startSession(GAME);
  el('overlay').hidden = true;
  el('play').blur(); // so Space drops blocks instead of pressing the hidden button
}

async function gameOver() {
  state = 'over';
  const finalScore = score();
  el('overlay-title').textContent = 'Game over';
  el('overlay-text').textContent = 'Your tower reached';
  el('overlay-score').hidden = false;
  el('overlay-score').textContent = finalScore;
  el('overlay-result').textContent = 'Saving…';
  el('play').textContent = 'Play again';
  el('play').disabled = true;
  setTimeout(() => {
    el('overlay').hidden = false;
    overlayShownAt = performance.now();
  }, 600);

  const result = await session.finish(finalScore);
  el('overlay-result').textContent = describeResult(result);
  el('play').disabled = false;
  if (result.saved) leaderboard.refresh();
}

function onAction() {
  if (state === 'playing') drop();
  else if (state === 'ready') start();
}

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  onAction();
});
document.addEventListener('keydown', (event) => {
  // Let typing in the login form and pressing buttons work normally
  if (event.target instanceof Element && event.target.closest('input, button, textarea')) return;
  if (event.code === 'Space' || event.code === 'Enter') {
    event.preventDefault();
    // Restart only after the result has been on screen for a moment, so fast tapping doesn't skip it
    if (state === 'over') {
      const resultSeen = !el('overlay').hidden && performance.now() - overlayShownAt > 1000;
      if (resultSeen && !el('play').disabled) start();
    } else {
      onAction();
    }
  }
});
el('play').addEventListener('click', start);
// Leaving mid-game counts as a drop-off
window.addEventListener('pagehide', () => {
  if (session?.active) session.quit();
});

// ---------- update & draw ----------

function update(dt) {
  if (state === 'playing') {
    mover.x += mover.dir * speed() * dt;
    if (mover.x <= 0) { mover.x = 0; mover.dir = 1; }
    if (mover.x + mover.w >= W) { mover.x = W - mover.w; mover.dir = -1; }
  }
  // Keep the sliding block around 1/3 from the top of the screen
  const target = Math.max(0, 90 - (GROUND_Y - (tower.length + 1) * BLOCK_H));
  camera += (target - camera) * Math.min(1, dt * 6);

  for (const piece of offcuts) {
    piece.vy += GRAVITY * dt;
    piece.y += piece.vy * dt;
  }
  offcuts = offcuts.filter((piece) => piece.y + camera < H + 20);
}

function drawBlock(x, y, w, hue, flash = false) {
  x = Math.round(x);
  y = Math.round(y);
  w = Math.round(w);
  ctx.fillStyle = flash ? '#ffffff' : blockColor(hue, 58);
  ctx.fillRect(x, y, w, BLOCK_H);
  if (flash) return;
  ctx.fillStyle = blockColor(hue, 76); // top & left highlight
  ctx.fillRect(x, y, w, 1);
  ctx.fillRect(x, y, 1, BLOCK_H);
  ctx.fillStyle = blockColor(hue, 36); // bottom & right shadow
  ctx.fillRect(x, y + BLOCK_H - 1, w, 1);
  ctx.fillRect(x + w - 1, y, 1, BLOCK_H);
  ctx.fillStyle = blockColor(hue, 48); // brick seams
  for (let sx = x + 6; sx < x + w - 2; sx += 12) ctx.fillRect(sx, y + 2, 1, BLOCK_H - 4);
}

// Fixed pseudo-random star field
const STARS = Array.from({ length: 40 }, (_, i) => ({
  x: (i * 53) % W,
  y: (i * 97) % 600,
  big: i % 7 === 0,
}));

function drawBackground() {
  // Sky darkens from dusk to night as the tower grows
  const night = Math.min(1, camera / 500);
  const bands = 8;
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    const lightness = 34 - night * 22 - t * 8;
    ctx.fillStyle = `hsl(${250 - t * 30} 45% ${Math.max(6, lightness)}%)`;
    ctx.fillRect(0, Math.floor((i * H) / bands), W, Math.ceil(H / bands));
  }
  // Stars fade in with height, with a little parallax
  ctx.fillStyle = `rgba(255, 246, 224, ${0.2 + night * 0.8})`;
  for (const star of STARS) {
    const y = (star.y + camera * 0.3) % 600 - 300;
    if (y < 0 || y > H) continue;
    ctx.fillRect(star.x, Math.round(y), 1, 1);
    if (star.big) {
      ctx.fillRect(star.x - 1, Math.round(y), 3, 1);
      ctx.fillRect(star.x, Math.round(y) - 1, 1, 3);
    }
  }
  // Ground
  const groundY = Math.round(GROUND_Y + camera);
  if (groundY < H) {
    ctx.fillStyle = '#2f8a45';
    ctx.fillRect(0, groundY, W, 2);
    ctx.fillStyle = '#3a2a1e';
    ctx.fillRect(0, groundY + 2, W, H - groundY);
    ctx.fillStyle = '#5ad36a';
    for (let x = 0; x < W; x += 4) ctx.fillRect(x, groundY - 1, 2, 1);
  }
}

function draw(now) {
  drawBackground();
  tower.forEach((block, i) => {
    const y = screenY(i);
    if (y > -BLOCK_H && y < H) drawBlock(block.x, y, block.w, block.hue, i === tower.length - 1 && now < flashUntil);
  });
  for (const piece of offcuts) drawBlock(piece.x, piece.y + camera, piece.w, piece.hue);
  if (state === 'playing') drawBlock(mover.x, screenY(tower.length), mover.w, mover.hue);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw(now);
  requestAnimationFrame(frame);
}

reset();
state = 'ready';
requestAnimationFrame(frame);
