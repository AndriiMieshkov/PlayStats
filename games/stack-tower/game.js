// Stack Tower: a bee carries hive boxes over the tower; drop them. Overhangs are sawn off; perfect drops keep the
// width and every 3rd perfect in a row grows it back. Score = boxes placed. Rules live in logic.js.
import { loadAtlas } from '../shared/assets.js';
import { createGamePage } from '../shared/game-page.js';
import { setupPixelCanvas, spot } from '../shared/pixel.js';
import { BOX_H, createBoxes } from './boxes.js';
import { SOUNDS, dropBlock, dropSound, speedFor } from './logic.js';

const GAME = 'stack-tower';
const W = 144;
const H = 256;
const GROUND_Y = H - 24;      // screen y of the path when the camera is at 0
const BASE_Y = GROUND_Y - 11; // the boxes stand on a bench
const START_WIDTH = 64;
const DROP_COOLDOWN_MS = 250; // also keeps the score rate under the server's 5 points/s limit
const PROGRESS_EVERY = 5;     // analytics "progress" step every 5 boxes
const GRAVITY = 420;          // px/s² for falling offcuts and splinters
const HOVER = 7;              // the carried box hangs this far above the tower
const FALL_MS = 90;           // and falls onto it this fast
const DEMO_BOXES = 13;        // the demo starts over at this height
const STARS = Array.from({ length: 70 }, (_, i) => ({ x: Math.floor(spot(i, 1) * W), y: Math.floor(spot(i, 2) * 600), big: i % 9 === 0 }));

const canvas = document.getElementById('game');
const ctx = setupPixelCanvas(canvas, W, H);
const page = createGamePage(GAME, { sounds: SOUNDS });
const { el, sfx, reducedMotion } = page;

let garden;
let runner;  // the path is shared with Dodge Runner
let sprites;
let drawBox;

let state = 'loading'; // 'loading' | 'demo' | 'playing' | 'over'
let tower;   // placed boxes, bottom first: { x, w, sawn, landsAt }
let mover;   // carried box: { x, w, dir, spawnedAt }
let bits;    // falling pieces: { x, y, vx, vy, w, index } boxes or { …, color } splinters
let camera;  // how far the view has scrolled up, in px
let combo;
let perfects;
let glowUntil;
let session;
let overAt = 0;
let overlayShownAt = 0;
let demoError = 0; // how far off the demo drops the next box

function reset() {
  tower = [{ x: (W - START_WIDTH) / 2, w: START_WIDTH, sawn: null, landsAt: 0 }];
  bits = [];
  camera = 0;
  combo = 0;
  perfects = 0;
  glowUntil = 0;
  spawnMover();
}

const score = () => tower.length - 1;

function spawnMover() {
  const top = tower.at(-1);
  const fromLeft = tower.length % 2 === 0;
  mover = { x: fromLeft ? 0 : W - top.w, w: top.w, dir: fromLeft ? 1 : -1, spawnedAt: performance.now() };
  demoError = Math.random() < 0.6 ? 0 : (Math.random() - 0.5) * 12;
}

/** Screen y of the top edge of the box at tower index i. */
const screenY = (i) => BASE_Y - (i + 1) * BOX_H + camera;

/** Drops the carried box. Returns dropBlock's result (placed is null when it missed the tower). */
function place() {
  const now = performance.now();
  const result = dropBlock(tower.at(-1), mover, combo, { maxWidth: START_WIDTH, areaWidth: W });
  const { placed, offcut, perfect } = result;
  const index = tower.length;
  const y = screenY(index) - camera;
  combo = result.combo;
  if (offcut) bits.push({ ...offcut, y, vx: mover.dir * 18, vy: 0, index });
  if (!placed) return result;

  const sawn = offcut && (offcut.x < placed.x ? 'left' : 'right');
  tower.push({ ...placed, sawn, landsAt: now + FALL_MS });
  if (perfect) {
    perfects += 1;
    glowUntil = now + 350;
    splinters(placed.x, y + BOX_H, '#fff07a', 5);
    splinters(placed.x + placed.w, y + BOX_H, '#fff07a', 5);
  } else {
    splinters(sawn === 'left' ? placed.x : placed.x + placed.w, y + BOX_H / 2, '#c88a5a', 7);
  }
  spawnMover();
  return result;
}

function splinters(x, y, color, count) {
  for (let i = 0; i < count; i++) bits.push({ x, y, vx: (Math.random() - 0.5) * 90, vy: -30 - Math.random() * 60, color });
}

function drop() {
  if (performance.now() - mover.spawnedAt < DROP_COOLDOWN_MS) return;
  const result = place();
  if (!result.placed) {
    sfx.play('miss');
    gameOver();
    return;
  }
  sfx.play(dropSound(result.perfect, result.combo));
  if (score() % PROGRESS_EVERY === 0) session.progress(score() / PROGRESS_EVERY);
  updateHud();
}

function updateHud() {
  el('score').textContent = score();
  el('combo').textContent = combo >= 2 ? `Perfect x${combo}` : '';
}

// ---------- game flow ----------

function start() {
  if (state === 'loading') return;
  sfx.play('button');
  reset();
  updateHud();
  state = 'playing';
  session = page.startSession();
  page.hideOverlay();
}

function gameOver() {
  state = 'over';
  overAt = performance.now();
  page.finish({
    score: score(),
    title: 'Timber!',
    text: `${score()} ${score() === 1 ? 'box' : 'boxes'} high, ${perfects} perfect`,
    delayMs: 600, // let the last box fall first
    onShown: () => { overlayShownAt = performance.now(); },
  });
}

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  if (state === 'playing') drop();
});
document.addEventListener('keydown', (event) => {
  // Let typing in the login form and pressing buttons work normally
  if (event.target instanceof Element && event.target.closest('input, button, a, textarea')) return;
  if ((event.code !== 'Space' && event.code !== 'Enter') || event.repeat) return;
  event.preventDefault();
  if (state === 'playing') drop();
  else if (state === 'demo') start();
  else if (state === 'over') {
    // Restart only after the result has been on screen for a moment, so fast tapping doesn't skip it
    const resultSeen = !el('overlay').hidden && performance.now() - overlayShownAt > 1000;
    if (resultSeen && !el('play').disabled) start();
  }
});
el('play').addEventListener('click', start);

// ---------- update ----------

function update(dt, now) {
  if (state === 'playing' || state === 'demo') {
    const before = mover.x;
    mover.x += mover.dir * speedFor(score()) * dt;
    if (mover.x <= 0) { mover.x = 0; mover.dir = 1; }
    if (mover.x + mover.w >= W) { mover.x = W - mover.w; mover.dir = -1; }
    if (state === 'demo') demoDrop(before);
  }
  camera += (cameraTarget(now) - camera) * Math.min(1, dt * (state === 'over' ? 2 : 6));

  for (const bit of bits) {
    bit.vy += GRAVITY * dt;
    bit.x += bit.vx * dt;
    bit.y += bit.vy * dt;
  }
  bits = bits.filter((bit) => bit.y + camera < H + 20 && bit.y < GROUND_Y);
}

/** The demo drops when the box passes over the tower, give or take a little. */
function demoDrop(before) {
  const goal = tower.at(-1).x + demoError;
  if ((before - goal) * (mover.x - goal) > 0) return;
  place();
  if (tower.length > DEMO_BOXES) reset();
}

function cameraTarget(now) {
  // Keep the carried box a third of the way down (lower in the demo, below the start card)
  const top = Math.max(0, (state === 'demo' ? 170 : 90) - (BASE_Y - (tower.length + 1) * BOX_H));
  const sincePan = now - overAt - 1200;
  if (state !== 'over' || reducedMotion.matches || sincePan < 0) return top;
  // Afterwards the view travels down the finished tower and back up
  return top * (0.5 + 0.5 * Math.cos(sincePan / (1500 + top * 6)));
}

// ---------- draw ----------

const clamp01 = (t) => Math.max(0, Math.min(1, t));

function tile(atlas, frame, width, y) {
  for (let x = 0; x < W; x += width) atlas.draw(ctx, frame, x, Math.round(y));
}

function drawBackground() {
  // Dusk over the garden, then night, then the stars
  const night = clamp01((camera - 60) / 300);
  const high = clamp01((camera - 500) / 400);
  tile(sprites, 'stack-sky/dusk-0', 16, 0);
  for (const [frame, alpha] of [['night', night], ['stars', high]]) {
    if (alpha === 0) continue;
    ctx.globalAlpha = alpha;
    tile(sprites, `stack-sky/${frame}-0`, 16, 0);
  }
  ctx.globalAlpha = 0.25 + night * 0.75;
  ctx.fillStyle = '#fff6e0';
  for (const star of STARS) {
    const y = Math.round((star.y + camera * 0.15) % 600 - 300);
    if (y < 0 || y > H) continue;
    ctx.fillRect(star.x, y, 1, 1);
    if (star.big) {
      ctx.fillRect(star.x - 1, y, 3, 1);
      ctx.fillRect(star.x, y - 1, 1, 3);
    }
  }
  ctx.globalAlpha = 1;

  garden.draw(ctx, 'garden-props/moon-0', W - 46, Math.round(-110 + camera * 0.3));
  // Clouds drift past on the way up
  for (let i = 0; i < 7; i++) {
    const y = Math.round(70 - i * 130 + camera * 0.55);
    if (y > -48 && y < H) garden.draw(ctx, `garden-props/cloud${i % 2 + 1}-0`, Math.floor(spot(i, 5) * (W - 20)) - 14, y);
  }
  garden.draw(ctx, 'garden-layers/hills-0', -40, Math.round(GROUND_Y - 84 + camera * 0.5));
  garden.draw(ctx, 'garden-layers/trees-0', -70, Math.round(GROUND_Y - 72 + camera * 0.7));
  garden.draw(ctx, 'garden-layers/bed-0', -20, Math.round(GROUND_Y - 60 + camera));
  tile(runner, 'runner-ground/path-0', 64, GROUND_Y + camera);
  sprites.draw(ctx, 'stack-stand/bench-0', (W - 88) / 2, Math.round(GROUND_Y - 11 + camera));
}

/** A height mark every 10 boxes. */
function drawMarks() {
  ctx.font = '8px "Press Start 2P", monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255, 246, 224, 0.6)';
  for (let n = 10; n <= tower.length + 8; n += 10) {
    const y = Math.round(screenY(n));
    if (y < -8 || y > H) continue;
    ctx.fillText(n, 3, y - 2);
    ctx.fillRect(3, y, 16, 1);
  }
}

function drawTower(now) {
  tower.forEach((box, i) => {
    const y = screenY(i);
    if (y < -BOX_H || y > H) return;
    const falling = clamp01((box.landsAt - now) / FALL_MS);
    drawBox(ctx, box.x, y - HOVER * falling ** 0.5, box.w, i, box.sawn);
  });
  const top = tower.at(-1);
  const y = Math.round(screenY(tower.length - 1));
  if (now < top.landsAt) return;
  ctx.fillStyle = '#1a1423';
  ctx.fillRect(Math.round(top.x), y - 1, Math.round(top.w), 1);
  if (now < glowUntil) { // a perfect drop glows gold
    ctx.globalAlpha = (glowUntil - now) / 350;
    ctx.fillStyle = '#fff07a';
    ctx.fillRect(Math.round(top.x) - 1, y - 1, Math.round(top.w) + 2, BOX_H + 1);
    ctx.globalAlpha = 1;
  }
}

function drawMover(now) {
  const x = Math.round(mover.x);
  const y = Math.round(screenY(tower.length)) - HOVER;
  const middle = Math.round(mover.x + mover.w / 2);
  const bob = Math.round(Math.sin(now / 130));
  ctx.fillStyle = '#e8dcc4'; // two ropes from the bee to the box
  const reach = Math.min(mover.w / 2 - 2, 14);
  for (let i = 0; i <= 8; i++) {
    const offset = Math.round((reach * i) / 8);
    ctx.fillRect(middle - offset, y - 9 + i, 1, 1);
    ctx.fillRect(middle + offset, y - 9 + i, 1, 1);
  }
  ctx.fillStyle = '#1a1423';
  ctx.fillRect(x, y - 1, Math.round(mover.w), 1);
  drawBox(ctx, x, y, mover.w, tower.length);
  ctx.save();
  ctx.translate(middle, y - 26 + bob);
  if (mover.dir < 0) ctx.scale(-1, 1);
  garden.draw(ctx, `garden-bee/bee-${Math.floor(now / 60) % 4}`, -12, 0);
  ctx.restore();
}

function draw(now) {
  drawBackground();
  drawMarks();
  drawTower(now);
  for (const bit of bits) {
    if (bit.color) {
      ctx.fillStyle = bit.color;
      ctx.fillRect(Math.round(bit.x), Math.round(bit.y + camera), 2, 2);
    } else {
      drawBox(ctx, bit.x, bit.y + camera, bit.w, bit.index);
    }
  }
  if (state !== 'over') drawMover(now);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
  last = now;
  const still = state === 'demo' && reducedMotion.matches;
  if (!still) update(dt, now);
  draw(still ? tower.at(-1).landsAt + 1000 : now);
  requestAnimationFrame(frame);
}

Promise.all(['garden', 'dodge-runner', GAME].map(loadAtlas))
  .then((atlases) => {
    [garden, runner, sprites] = atlases;
    drawBox = createBoxes(sprites);
    reset();
    for (let i = 0; i < 4; i++) { // the first picture already shows a small tower
      mover.x = tower.at(-1).x + [0, 4, 0, -5][i];
      place();
    }
    bits = [];
    state = 'demo';
    requestAnimationFrame(frame);
  })
  .catch(() => page.showError('Could not load the game art. Please reload the page.'));
