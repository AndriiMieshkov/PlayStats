// Memory Flip: find the 8 pairs on a 4×4 board. Scoring and dealing live in logic.js.
import { startSession } from '../shared/playstats-sdk.js';
import { loadAtlas } from '../shared/assets.js';
import { setupPixelCanvas, toCanvasPoint } from '../shared/pixel.js';
import { createSoundPlayer } from '../shared/sound.js';
import { describeResult, mountAccount, mountLeaderboard, mountServerStatus, mountSoundToggle } from '../shared/ui.js';
import { ICONS, SOUNDS, createDeck, scoreFor } from './logic.js';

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
const PAIRS = ICONS.length;

const canvas = document.getElementById('game');
const ctx = setupPixelCanvas(canvas, W, H);
const el = (id) => document.getElementById(id);
const leaderboard = mountLeaderboard(el('leaderboard'), GAME);
mountAccount(el('account'));
mountServerStatus(el('server-status'));
mountSoundToggle(el('sound'));
const sfx = createSoundPlayer(SOUNDS);
// Result sounds wait for the flip to finish turning, so the two don't blur together
const RESULT_SOUND_DELAY_MS = 160;

// ---------- card images (from the Aseprite sprite sheet) ----------

const ICON_SIZE = 16;
const SPARKLE_FRAMES = 4;
const SPARKLE_FRAME_MS = 80;

let atlas;
let cardBack;
const faces = {};
const matchedFaces = {};

/** Pre-renders each card face (frame + icon) once, so a flip is a single drawImage. */
function composeCard(frameName, icon) {
  const card = document.createElement('canvas');
  card.width = CARD_W;
  card.height = CARD_H;
  const c = card.getContext('2d');
  c.imageSmoothingEnabled = false;
  atlas.draw(c, frameName, 0, 0);
  if (icon) atlas.draw(c, `memory-icons/${icon}-0`, (CARD_W - ICON_SIZE) / 2, (CARD_H - ICON_SIZE) / 2);
  return card;
}

async function loadArt() {
  atlas = await loadAtlas(GAME);
  cardBack = composeCard('memory-cards/back-0');
  for (const icon of ICONS) {
    faces[icon] = composeCard('memory-cards/face-0', icon);
    matchedFaces[icon] = composeCard('memory-cards/matched-0', icon);
  }
}

// ---------- game state ----------

let state;      // 'ready' | 'playing' | 'over'
let cards;      // { icon, x, y, flip (0 back … 1 face), faceUp, matched, matchedAt }
let picked;     // indexes of face-up unmatched cards (0–2)
let busy;       // waiting to flip a mismatch back
let pairs;
let misses;
let startedAt;
let session;

function deal() {
  cards = createDeck(ICONS).map((icon, i) => ({
    icon,
    x: LEFT + (i % COLS) * (CARD_W + GAP),
    y: TOP + Math.floor(i / COLS) * (CARD_H + GAP),
    flip: 0,
    faceUp: false,
    matched: false,
    matchedAt: 0,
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
  sfx.play('flip');
  picked.push(index);
  if (picked.length < 2) return;

  const [a, b] = picked.map((i) => cards[i]);
  picked = [];
  if (a.icon === b.icon) {
    a.matched = b.matched = true;
    a.matchedAt = b.matchedAt = performance.now();
    pairs += 1;
    session.progress(pairs);
    setTimeout(() => sfx.play('match'), RESULT_SOUND_DELAY_MS);
    if (pairs === PAIRS) gameOver();
  } else {
    misses += 1;
    setTimeout(() => sfx.play('mismatch'), RESULT_SOUND_DELAY_MS);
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
  sfx.play('button');
  deal();
  state = 'playing';
  el('overlay').hidden = true;
}

async function gameOver() {
  state = 'over';
  const finalScore = scoreFor(elapsedSeconds(), misses);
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

function drawCard(card, now) {
  // Flip by squashing horizontally: back shrinks to 0, then the face grows back
  const showFace = card.flip >= 0.5;
  const scale = Math.abs(card.flip * 2 - 1);
  const w = Math.max(1, Math.round(CARD_W * scale));
  const x = Math.round(card.x + (CARD_W - w) / 2);
  ctx.fillStyle = 'rgba(8, 20, 14, 0.45)'; // drop shadow on the felt
  ctx.fillRect(x + 1, card.y + 2, w, CARD_H - 1);
  const image = showFace ? (card.matched ? matchedFaces : faces)[card.icon] : cardBack;
  ctx.drawImage(image, x, card.y, w, CARD_H);
  if (card.matched) drawSparkles(card, now);
}

/** Two twinkles at opposite corners right after a pair is matched (the second one a frame later). */
function drawSparkles(card, now) {
  const corners = [[card.x + CARD_W - 7, card.y - 2], [card.x - 2, card.y + CARD_H - 7]];
  corners.forEach(([x, y], i) => {
    const frame = Math.floor((now - card.matchedAt) / SPARKLE_FRAME_MS) - i;
    if (frame >= 0 && frame < SPARKLE_FRAMES) atlas.draw(ctx, `sparkle/sparkle-${frame}`, x, y);
  });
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
  cards.forEach((card) => drawCard(card, now));
  requestAnimationFrame(loop);
}

loadArt()
  .then(() => {
    deal();
    state = 'ready';
    requestAnimationFrame(loop);
  })
  .catch(() => {
    el('overlay-text').textContent = 'Could not load the game art. Please reload the page.';
    el('play').hidden = true;
  });
