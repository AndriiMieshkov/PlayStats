// Hive Mind: 7 days, 5 bees a day. Tap the meadow to send your bees; then the rival hive, run by the Bees
// Algorithm, sends its own. Both harvest the same meadow, so patches run dry. Rules and the algorithm: logic.js.
import { startSession } from '../shared/playstats-sdk.js';
import { loadAtlas } from '../shared/assets.js';
import { setupPixelCanvas, toCanvasPoint } from '../shared/pixel.js';
import { createSoundPlayer } from '../shared/sound.js';
import { describeResult, mountAccount, mountLeaderboard, mountServerStatus, mountSoundToggle } from '../shared/ui.js';
import {
  BEES_PER_DAY, DAYS, FIELD, HEIGHT, HIVES, REVEAL_RADIUS, SOUNDS, WIDTH, createBeesAlgorithm, createMeadow,
  createRng, harvest, scoreFor,
} from './logic.js';

const GAME = 'hive-mind';
const BEE_SPEED = 150;          // px/s
const GATHER_MS = 250;          // time spent on a flower
const RIVAL_STAGGER_MS = 180;   // rival bees leave one after another
const EMPTY_THRESHOLD = 2;      // nectar below this plays the "nothing here" sound
const FLOWER_TYPES = ['daisy', 'tulip', 'bluebell'];

const canvas = document.getElementById('game');
const ctx = setupPixelCanvas(canvas, WIDTH, HEIGHT);
const el = (id) => document.getElementById(id);
const leaderboard = mountLeaderboard(el('leaderboard'), GAME);
mountAccount(el('account'));
mountServerStatus(el('server-status'));
mountSoundToggle(el('sound'));
const sfx = createSoundPlayer(SOUNDS);

let atlas;
let background;   // pre-rendered grass
let fog;          // offscreen canvas; revealed circles are cut out of it

// ---------- game state ----------

let state = 'loading'; // 'loading' | 'ready' | 'player' | 'rival' | 'over'
let meadow;
let rival;            // the Bees Algorithm
let flowers;          // per patch: [{ x, y, type }] drawn while the patch has nectar left
let reveals;          // [{ x, y }] spots bees have visited
let bees;             // flying bees
let drops;            // honey drops floating up from harvests
let day;
let beesLeft;
let totals;
let rivalResults;
let session;
let showMind = false;

function newGame() {
  const seed = (Date.now() ^ (Math.random() * 2 ** 32)) >>> 0;
  meadow = createMeadow(createRng(seed));
  rival = createBeesAlgorithm(createRng(seed + 1));
  flowers = meadow.patches.map((patch, i) => plantFlowers(patch, createRng(seed + 100 + i), FLOWER_TYPES[i % 3]));
  reveals = [];
  bees = [];
  drops = [];
  day = 1;
  beesLeft = BEES_PER_DAY;
  totals = { player: 0, rival: 0 };
  resetFog();
  updateHud();
}

/** Flowers scattered over a patch; richer patches get more. */
function plantFlowers(patch, rng, type) {
  const count = Math.max(3, Math.min(16, Math.round(patch.initial / 14)));
  return Array.from({ length: count }, () => {
    const angle = rng() * Math.PI * 2;
    const distance = Math.sqrt(rng()) * patch.radius * 0.85;
    return { x: patch.x + Math.cos(angle) * distance, y: patch.y + Math.sin(angle) * distance, type };
  });
}

function updateHud() {
  el('day').textContent = Math.min(day, DAYS);
  el('you').textContent = scoreFor(totals.player);
  el('rival').textContent = scoreFor(totals.rival);
}

function setStatus(text) {
  el('status').textContent = text;
}

// ---------- flights ----------

/** Sends a bee from its hive to (x, y); it harvests on arrival and flies home. */
function launch(team, target, delayMs = 0) {
  const hive = HIVES[team];
  const distance = Math.hypot(target.x - hive.x, target.y - hive.y);
  const flightMs = Math.max(300, (distance / BEE_SPEED) * 1000);
  bees.push({ team, hive, target, start: performance.now() + delayMs, flightMs, harvested: false, done: false });
}

/** Position along the flight: out, gather (hover), back. Returns null before take-off. */
function beePosition(bee, now) {
  const t = now - bee.start;
  if (t < 0) return null;
  const ease = (p) => p * p * (3 - 2 * p);
  const lerp = (a, b, p) => ({ x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p });
  if (t < bee.flightMs) return { ...lerp(bee.hive, bee.target, ease(t / bee.flightMs)), phase: 'out' };
  if (t < bee.flightMs + GATHER_MS) return { ...bee.target, phase: 'gather' };
  const back = (t - bee.flightMs - GATHER_MS) / bee.flightMs;
  if (back < 1) return { ...lerp(bee.target, bee.hive, ease(back)), phase: 'back' };
  return { ...bee.hive, phase: 'home' };
}

function arrive(bee) {
  bee.harvested = true;
  const amount = harvest(meadow, bee.target.x, bee.target.y);
  totals[bee.team] += amount;
  reveal(bee.target);
  const count = amount < EMPTY_THRESHOLD ? 0 : amount < 15 ? 1 : amount < 40 ? 2 : 3;
  for (let i = 0; i < count; i++) {
    drops.push({ x: bee.target.x + (i - (count - 1) / 2) * 6, y: bee.target.y - 4, born: performance.now() + i * 90 });
  }
  if (bee.team === 'player') {
    sfx.play(amount < EMPTY_THRESHOLD ? 'empty' : 'nectar');
  } else {
    rivalResults.push({ target: bee.target, amount });
  }
  updateHud();
}

function updateFlights(now) {
  for (const bee of bees) {
    const pos = beePosition(bee, now);
    if (!pos) continue;
    if (!bee.harvested && pos.phase !== 'out') arrive(bee);
    if (pos.phase === 'home') bee.done = true;
  }
  bees = bees.filter((bee) => !bee.done);
  drops = drops.filter((drop) => now - drop.born < 900);

  const flying = (team) => bees.some((bee) => bee.team === team);
  if (state === 'player' && beesLeft === 0 && !flying('player')) startRivalTurn();
  else if (state === 'rival' && !flying('rival')) endDay();
}

// ---------- days ----------

function startRivalTurn() {
  state = 'rival';
  setStatus('The rival hive is foraging…');
  rivalResults = [];
  rival.plan(BEES_PER_DAY).forEach((target, i) => launch('rival', target, i * RIVAL_STAGGER_MS));
}

function endDay() {
  rival.learn(rivalResults);
  session.progress(day);
  if (day === DAYS) {
    gameOver();
    return;
  }
  day += 1;
  beesLeft = BEES_PER_DAY;
  state = 'player';
  setStatus(`Day ${day}: tap the meadow to send your ${BEES_PER_DAY} bees.`);
  updateHud();
}

function start() {
  sfx.play('button');
  newGame();
  session = startSession(GAME);
  state = 'player';
  setStatus(`Day 1: tap the meadow to send your ${BEES_PER_DAY} bees.`);
  el('overlay').hidden = true;
  el('play').blur();
}

async function gameOver() {
  state = 'over';
  const you = scoreFor(totals.player);
  const them = scoreFor(totals.rival);
  setStatus('');
  el('overlay-title').textContent = you > them ? 'Your hive wins!' : you === them ? 'A tie!' : 'The rival hive wins';
  el('overlay-text').textContent = `You ${you} · Rival ${them} nectar`;
  el('overlay-score').hidden = false;
  el('overlay-score').textContent = you;
  el('overlay-result').textContent = 'Saving…';
  el('play').textContent = 'Play again';
  el('play').disabled = true;
  el('overlay').hidden = false;

  const result = await session.finish(you);
  el('overlay-result').textContent = describeResult(result);
  el('play').disabled = false;
  if (result.saved) leaderboard.refresh();
}

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  if (state !== 'player' || beesLeft === 0) return;
  const { x, y } = toCanvasPoint(canvas, event);
  if (x < FIELD.left || x > FIELD.right || y < FIELD.top || y > FIELD.bottom) return;
  beesLeft -= 1;
  sfx.play('buzz');
  launch('player', { x, y });
  setStatus(beesLeft > 0 ? `${beesLeft} bee${beesLeft === 1 ? '' : 's'} left today.` : 'Your bees are on their way…');
});
el('play').addEventListener('click', start);
el('mind').addEventListener('click', () => {
  showMind = !showMind;
  el('mind').textContent = showMind ? "Hide the rival's mind" : "Show the rival's mind";
  el('mind').setAttribute('aria-pressed', String(showMind));
});
window.addEventListener('pagehide', () => {
  if (session?.active) session.quit();
});

// ---------- drawing ----------

function offscreen(width, height) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const context = c.getContext('2d');
  context.imageSmoothingEnabled = false;
  return { canvas: c, ctx: context };
}

function buildBackground() {
  const { canvas: c, ctx: g } = offscreen(WIDTH, HEIGHT);
  for (let y = 0; y < HEIGHT; y += 16) {
    for (let x = 0; x < WIDTH; x += 16) atlas.draw(g, 'hive-grass/grass-0', x, y);
  }
  // a path of packed earth along the bottom where the hives stand
  g.fillStyle = '#5e3420';
  g.fillRect(0, FIELD.bottom + 8, WIDTH, HEIGHT - FIELD.bottom - 8);
  g.fillStyle = '#9a5b34';
  g.fillRect(0, FIELD.bottom + 8, WIDTH, 1);
  return c;
}

/** Dithered dark fog over the meadow; reveal() cuts crisp pixel circles out of it. */
function resetFog() {
  fog = offscreen(WIDTH, HEIGHT);
  fog.ctx.fillStyle = 'rgba(20, 16, 31, 0.86)';
  fog.ctx.fillRect(0, 0, WIDTH, FIELD.bottom + 6);
  fog.ctx.fillStyle = 'rgba(59, 45, 87, 0.9)';
  for (let y = 0; y < FIELD.bottom + 6; y += 2) {
    for (let x = y % 4 === 0 ? 0 : 1; x < WIDTH; x += 4) fog.ctx.fillRect(x, y, 1, 1);
  }
}

function reveal(point) {
  reveals.push(point);
  const r = REVEAL_RADIUS;
  for (let dy = -r; dy <= r; dy++) {
    const half = Math.floor(Math.sqrt(r * r - dy * dy));
    fog.ctx.clearRect(Math.round(point.x) - half, Math.round(point.y) + dy, half * 2 + 1, 1);
  }
}

const isRevealed = (x, y) => reveals.some((p) => Math.hypot(p.x - x, p.y - y) <= REVEAL_RADIUS);

function drawFlowers() {
  meadow.patches.forEach((patch, i) => {
    // fewer flowers bloom as the patch runs dry
    const blooming = Math.ceil(flowers[i].length * Math.max(0, patch.amount / patch.initial));
    flowers[i].slice(0, blooming).forEach((f) => {
      if (isRevealed(f.x, f.y)) atlas.draw(ctx, `hive-flowers/${f.type}-0`, Math.round(f.x - 3), Math.round(f.y - 4));
    });
  });
}

function drawMind() {
  // Each known site: a square of its search neighbourhood, brighter for the elite site
  rival.sites.forEach((site, rank) => {
    const s = Math.round(site.size);
    ctx.strokeStyle = rank === 0 ? '#d9a3ff' : 'rgba(217, 163, 255, 0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(site.x - s) + 0.5, Math.round(site.y - s) + 0.5, s * 2, s * 2);
    ctx.fillStyle = '#d9a3ff';
    ctx.fillRect(Math.round(site.x) - 1, Math.round(site.y) - 1, 3, 3);
  });
}

function drawBee(bee, now) {
  const pos = beePosition(bee, now);
  if (!pos || pos.phase === 'home') return;
  const frame = Math.floor(now / 80) % 2;
  const goingLeft = (pos.phase === 'back' ? bee.hive.x - bee.target.x : bee.target.x - bee.hive.x) < 0;
  const bob = pos.phase === 'gather' ? Math.round(Math.sin(now / 60)) : 0;
  const name = `hive-bees/${bee.team === 'player' ? 'bee' : 'rival'}-${frame}`;
  ctx.save();
  ctx.translate(Math.round(pos.x), Math.round(pos.y) + bob);
  if (goingLeft) ctx.scale(-1, 1);
  atlas.draw(ctx, name, -6, -6);
  ctx.restore();
}

function drawDrops(now) {
  for (const drop of drops) {
    const age = now - drop.born;
    if (age < 0) continue;
    ctx.globalAlpha = Math.max(0, 1 - age / 900);
    atlas.draw(ctx, 'hive-flowers/drop-0', Math.round(drop.x - 3), Math.round(drop.y - 5 - age / 60));
    ctx.globalAlpha = 1;
  }
}

function draw(now) {
  ctx.drawImage(background, 0, 0);
  if (meadow) drawFlowers();
  ctx.drawImage(fog.canvas, 0, 0);
  if (meadow && showMind) drawMind();
  atlas.draw(ctx, 'hive-hives/player-0', HIVES.player.x - 11, HIVES.player.y - 14);
  atlas.draw(ctx, 'hive-hives/rival-0', HIVES.rival.x - 11, HIVES.rival.y - 14);
  bees.forEach((bee) => drawBee(bee, now));
  drawDrops(now);
}

function loop(now) {
  if (state === 'player' || state === 'rival') updateFlights(now);
  draw(now);
  requestAnimationFrame(loop);
}

loadAtlas(GAME)
  .then((loaded) => {
    atlas = loaded;
    background = buildBackground();
    newGame();
    state = 'ready';
    requestAnimationFrame(loop);
  })
  .catch(() => {
    el('overlay-text').textContent = 'Could not load the game art. Please reload the page.';
    el('play').hidden = true;
  });
