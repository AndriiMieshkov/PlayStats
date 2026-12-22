// Memory Flip: find the 8 pairs on a 4×4 board. Scoring and dealing live in logic.js.
import { loadAtlas } from '../shared/assets.js';
import { createGamePage } from '../shared/game-page.js';
import { createOffscreen, setupPixelCanvas, toCanvasPoint } from '../shared/pixel.js';
import { drawCloth } from './cloth.js';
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
const DEAL_MS = 260;          // a card's flight from the top of the table
const DEAL_STAGGER_MS = 28;
const DEMO_FLIP_MS = 650;

const canvas = document.getElementById('game');
const ctx = setupPixelCanvas(canvas, W, H);
const page = createGamePage(GAME, { sounds: SOUNDS });
const { el, sfx, reducedMotion } = page;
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
  const { canvas: card, ctx: c } = createOffscreen(CARD_W, CARD_H);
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

let state;      // 'demo' | 'playing' | 'over'
let cards;      // { icon, x, y, dealtAt, flip (0 back … 1 face), faceUp, matched, matchedAt, missedAt }
let picked;     // indexes of face-up unmatched cards (0–2)
let busy;       // waiting to flip a mismatch back
let pairs;
let misses;
let startedAt;
let session;
let hovered = -1; // card under the mouse
let demoAt = 0;   // when the demo makes its next move

function deal() {
  const now = performance.now();
  cards = createDeck(ICONS).map((icon, i) => ({
    icon,
    x: LEFT + (i % COLS) * (CARD_W + GAP),
    y: TOP + Math.floor(i / COLS) * (CARD_H + GAP),
    dealtAt: now + i * DEAL_STAGGER_MS,
    flip: 0,
    faceUp: false,
    matched: false,
    matchedAt: 0,
    missedAt: 0,
  }));
  picked = [];
  busy = false;
  pairs = 0;
  misses = 0;
  startedAt = null;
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
    session = page.startSession();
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
    a.missedAt = b.missedAt = performance.now() + RESULT_SOUND_DELAY_MS;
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
  updateHud();
  state = 'playing';
  page.hideOverlay();
}

function gameOver() {
  state = 'over';
  updateHud();
  page.finish({
    score: scoreFor(elapsedSeconds(), misses),
    title: 'All pairs found!',
    text: `${elapsedSeconds().toFixed(1)}s, ${misses} misses`,
    delayMs: 700, // let the last pair finish flipping
  });
}

canvas.addEventListener('pointermove', (event) => {
  hovered = event.pointerType === 'mouse' ? cardAt(toCanvasPoint(canvas, event)) : -1;
});
canvas.addEventListener('pointerleave', () => { hovered = -1; });
canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  pick(cardAt(toCanvasPoint(canvas, event)));
});
el('play').addEventListener('click', start);

// ---------- demo behind the start card ----------

/** Opens one pair after another, then deals again. */
function playDemo(now) {
  if (now < demoAt) return;
  demoAt = now + DEMO_FLIP_MS;
  const open = cards.find((card) => card.faceUp && !card.matched);
  const next = cards.find((card) => !card.faceUp && (!open || card.icon === open.icon));
  if (!next) {
    deal();
    demoAt = now + 1200;
    return;
  }
  next.faceUp = true;
  if (!open) return;
  open.matched = next.matched = true;
  open.matchedAt = next.matchedAt = now + RESULT_SOUND_DELAY_MS;
  if (cards.every((card) => card.matched)) demoAt = now + 2000;
}

// ---------- draw ----------

const clamp01 = (t) => Math.max(0, Math.min(1, t));

function drawCard(card, now) {
  // Flip by squashing horizontally: back shrinks to 0, then the face grows back while the card is lifted
  const showFace = card.flip >= 0.5;
  const scale = Math.abs(Math.cos(card.flip * Math.PI));
  const w = Math.max(1, Math.round(CARD_W * scale));
  let lift = Math.sin(card.flip * Math.PI) * 4;
  let shift = 0;
  if (!reducedMotion.matches) {
    lift += (1 - clamp01((now - card.dealtAt) / DEAL_MS)) ** 2 * (card.y + CARD_H + 8);
    const sinceMatch = clamp01((now - card.matchedAt) / 260);
    if (card.matched) lift += Math.sin(sinceMatch * Math.PI) * 4;
    const sinceMiss = (now - card.missedAt) / 300;
    if (sinceMiss > 0 && sinceMiss < 1) shift = Math.round(Math.sin(sinceMiss * Math.PI * 5) * 2);
  }
  if (state === 'playing' && !busy && !card.faceUp && cards[hovered] === card) lift += 2;
  const x = Math.round(card.x + (CARD_W - w) / 2) + shift;
  const y = Math.round(card.y - lift);
  ctx.fillStyle = 'rgba(20, 16, 31, 0.45)'; // the shadow stays on the cloth
  ctx.fillRect(x + 1 + Math.round(lift / 2), card.y + 2, w, CARD_H - 1);
  const image = showFace ? (card.matched ? matchedFaces : faces)[card.icon] : cardBack;
  ctx.drawImage(image, x, y, w, CARD_H);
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

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
  last = now;
  for (const card of cards) {
    const target = card.faceUp ? 1 : 0;
    card.flip += Math.sign(target - card.flip) * Math.min(Math.abs(target - card.flip), FLIP_SPEED * dt);
  }
  if (state === 'playing') updateHud();
  if (state === 'demo' && !reducedMotion.matches) playDemo(now);
  drawCloth(ctx, W, H);
  cards.forEach((card) => drawCard(card, now));
  requestAnimationFrame(loop);
}

loadArt()
  .then(() => {
    deal();
    for (const icon of ICONS.slice(0, 3)) { // the first picture already shows some pairs
      for (const card of cards.filter((c) => c.icon === icon)) Object.assign(card, { faceUp: true, matched: true, flip: 1 });
    }
    demoAt = performance.now() + 1200;
    state = 'demo';
    requestAnimationFrame(loop);
  })
  .catch(() => page.showError('Could not load the game art. Please reload the page.'));
