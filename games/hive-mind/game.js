// Hive Mind: 7 days, 5 bees a day. Tap 5 spots on the meadow; then your bees and the rival hive's (run by the
// Bees Algorithm) fly at the same time. The flowers stay hidden: both hives only see what bees report, as coloured
// markers. Patches run dry and new ones bloom during the week. Rules and the algorithm: logic.js.
import { loadAtlas } from '../shared/assets.js';
import { createGamePage } from '../shared/game-page.js';
import { createOffscreen, setupPixelCanvas, toCanvasPoint } from '../shared/pixel.js';
import { createRng } from '../shared/rng.js';
import {
  BEES_PER_DAY, DAYS, FIELD, HEIGHT, HIVES, SOUNDS, WIDTH, blooming, createBeesAlgorithm, createMeadow,
  harvest, scoreFor, setDay,
} from './logic.js';

const GAME = 'hive-mind';
const BEE_SPEED = 150;          // px/s
const GATHER_MS = 250;          // time spent on a flower
const STAGGER_MS = 180;         // bees of a hive leave one after another
const EMPTY_THRESHOLD = 2;      // nectar below this plays the "nothing here" sound
const FLOWER_TYPES = ['daisy', 'tulip', 'bluebell'];
/** Report marker colours by nectar found (palette): nothing, a little, some, a lot, rich. Mirrored in index.html. */
const REPORT_COLOURS = [[0, '#5f6b7a'], [EMPTY_THRESHOLD, '#fff07a'], [10, '#ffd23f'], [25, '#f5862e'], [50, '#e8434f']];
const ARC = 14;                 // how high bees fly over the straight line to their spot
const BANNER_MS = 1100;         // "Day 2" on the meadow
const DEMO_LAUNCH_MS = 420;
const TEAM_OUTLINE = { player: '#1a1423', rival: '#d9a3ff' };

const canvas = document.getElementById('game');
const ctx = setupPixelCanvas(canvas, WIDTH, HEIGHT);
const page = createGamePage(GAME, { sounds: SOUNDS });
const { el, sfx, reducedMotion } = page;

let atlas;
let background;   // pre-rendered grass

// ---------- game state ----------

let state = 'loading'; // 'loading' | 'demo' | 'player' (placing pins) | 'flying' | 'over'
let meadow;
let rival;            // the Bees Algorithm
let flowers;          // per patch: [{ x, y, type }], shown when the week is over
let pins;             // today's targets the player has tapped
let reports;          // [{ x, y, amount, team, day }] what every bee found
let bees;             // flying bees
let drops;            // honey drops floating up from harvests
let day;
let totals;
let results;          // today's harvests per team
let session;
let showMind = false;
let bannerAt = -Infinity;
let revealedAt = 0;   // when the flowers started to show
let demoAt = 0;

function newGame() {
  const seed = (Date.now() ^ (Math.random() * 2 ** 32)) >>> 0;
  meadow = createMeadow(createRng(seed));
  rival = createBeesAlgorithm(createRng(seed + 1));
  flowers = meadow.patches.map((patch, i) => plantFlowers(patch, createRng(seed + 100 + i), FLOWER_TYPES[i % 3]));
  pins = [];
  reports = [];
  bees = [];
  drops = [];
  day = 1;
  totals = { player: 0, rival: 0 };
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
  const height = (p) => Math.sin(p * Math.PI) * ARC;
  if (t < bee.flightMs) return { ...lerp(bee.hive, bee.target, ease(t / bee.flightMs)), height: height(t / bee.flightMs), phase: 'out' };
  if (t < bee.flightMs + GATHER_MS) return { ...bee.target, height: 0, phase: 'gather' };
  const back = (t - bee.flightMs - GATHER_MS) / bee.flightMs;
  if (back < 1) return { ...lerp(bee.target, bee.hive, ease(back)), height: height(back), phase: 'back' };
  return { ...bee.hive, height: 0, phase: 'home' };
}

function arrive(bee) {
  bee.harvested = true;
  if (state === 'demo') {
    drops.push({ x: bee.target.x, y: bee.target.y - 4, born: performance.now() });
    return;
  }
  const amount = harvest(meadow, bee.target.x, bee.target.y);
  totals[bee.team] += amount;
  reports.push({ x: bee.target.x, y: bee.target.y, amount, team: bee.team, day });
  results[bee.team].push({ target: bee.target, x: bee.target.x, y: bee.target.y, amount });
  const count = amount < EMPTY_THRESHOLD ? 0 : amount < 15 ? 1 : amount < 40 ? 2 : 3;
  for (let i = 0; i < count; i++) {
    drops.push({ x: bee.target.x + (i - (count - 1) / 2) * 6, y: bee.target.y - 4, born: performance.now() + i * 90 });
  }
  if (bee.team === 'player') sfx.play(amount < EMPTY_THRESHOLD ? 'empty' : 'nectar');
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
  if (state === 'flying' && bees.length === 0) endDay();
}

// ---------- days ----------

/** Both hives fly at once: the rival chose its targets without seeing yours. */
function fly() {
  state = 'flying';
  setStatus('Both hives are foraging…');
  results = { player: [], rival: [] };
  // The rival chose without seeing today's pins; bees of both hives leave together and land as they arrive
  rival.plan(BEES_PER_DAY).forEach((target, i) => launch('rival', target, i * STAGGER_MS));
  pins.forEach((target, i) => launch('player', target, i * STAGGER_MS));
  pins = [];
}

function endDay() {
  // The rival learns from its own bees and from watching yours
  rival.learn(results.rival, results.player);
  session.progress(day);
  if (day === DAYS) {
    gameOver();
    return;
  }
  day += 1;
  setDay(meadow, day);
  state = 'player';
  bannerAt = performance.now();
  setStatus(`Day ${day}: a new patch bloomed somewhere. Tap ${BEES_PER_DAY} spots.`);
  updateHud();
}

function start() {
  sfx.play('button');
  newGame();
  updateHud();
  bannerAt = performance.now();
  session = page.startSession();
  state = 'player';
  setStatus(`Day 1: tap ${BEES_PER_DAY} spots to send your bees.`);
  page.hideOverlay();
}

function gameOver() {
  state = 'over';
  revealedAt = performance.now();
  setStatus('The flowers are revealed: see where the nectar was.');
  const you = scoreFor(totals.player);
  const them = scoreFor(totals.rival);
  page.finish({
    score: you,
    title: you > them ? 'Your hive wins!' : you === them ? 'A tie!' : 'The rival hive wins',
    text: `You ${you} · Rival ${them} nectar`,
    delayMs: 1500, // a moment to see the revealed meadow
  });
}

/** Behind the start card the flowers are in the open and both hives' bees keep commuting to them. */
function playDemo(now) {
  if (now < demoAt) return;
  demoAt = now + DEMO_LAUNCH_MS;
  const patch = Math.floor(Math.random() * flowers.length);
  const flower = flowers[patch][Math.floor(Math.random() * flowers[patch].length)];
  launch(Math.random() < 0.5 ? 'player' : 'rival', flower);
}

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  if (state !== 'player') return;
  const { x, y } = toCanvasPoint(canvas, event);
  if (x < FIELD.left || x > FIELD.right || y < FIELD.top || y > FIELD.bottom) return;
  pins.push({ x, y, at: performance.now() });
  sfx.play('buzz');
  const left = BEES_PER_DAY - pins.length;
  if (left === 0) fly();
  else setStatus(`${left} more spot${left === 1 ? '' : 's'} to choose today.`);
});
el('play').addEventListener('click', start);
el('mind').addEventListener('click', () => {
  showMind = !showMind;
  el('mind').textContent = showMind ? "Hide the rival's mind" : "Show the rival's mind";
  el('mind').setAttribute('aria-pressed', String(showMind));
});

// ---------- drawing ----------

function buildBackground() {
  const { canvas: c, ctx: g } = createOffscreen(WIDTH, HEIGHT);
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

/** End of the week: every patch that bloomed, with fewer flowers the more it was drained. */
function drawFlowers() {
  const demo = state === 'demo';
  const grown = demo || reducedMotion.matches ? Infinity : performance.now() - revealedAt;
  for (const patch of demo ? meadow.patches : blooming(meadow)) {
    const i = meadow.patches.indexOf(patch);
    const left = Math.ceil(flowers[i].length * Math.max(0, patch.amount / patch.initial));
    // They pop up one after another
    flowers[i].slice(0, left).forEach((f, n) => {
      const age = grown - i * 60 - n * 30;
      if (age > 0) atlas.draw(ctx, `hive-flowers/${f.type}-0`, Math.round(f.x - 3), Math.round(f.y - 4) - (age < 90 ? 2 : 0));
    });
  }
}

const reportColour = (amount) => REPORT_COLOURS.filter(([min]) => amount >= min).at(-1)[1];

/** What bees found: a 5×5 dot coloured by nectar, outlined in the hive's colour; older days fade. */
function drawReports() {
  for (const report of reports) {
    const x = Math.round(report.x);
    const y = Math.round(report.y);
    ctx.globalAlpha = report.day >= day - 1 ? 1 : 0.55;
    ctx.fillStyle = TEAM_OUTLINE[report.team];
    ctx.fillRect(x - 3, y - 3, 7, 7);
    ctx.fillStyle = reportColour(report.amount);
    ctx.fillRect(x - 2, y - 2, 5, 5);
  }
  ctx.globalAlpha = 1;
}

/** Today's chosen spots: a small cross, with a ring that closes in when it is placed. */
function drawPins(now) {
  ctx.fillStyle = '#fff6e0';
  for (const pin of pins) {
    const x = Math.round(pin.x);
    const y = Math.round(pin.y);
    ctx.fillRect(x - 2, y, 5, 1);
    ctx.fillRect(x, y - 2, 1, 5);
    const ring = Math.round(9 - (now - pin.at) / 25);
    if (ring > 3 && !reducedMotion.matches) {
      for (const [dx, dy] of [[-ring, 0], [ring, 0], [0, -ring], [0, ring]]) ctx.fillRect(x + dx, y + dy, 1, 1);
    }
  }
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
  ctx.fillStyle = 'rgba(26, 20, 35, 0.3)'; // the shadow runs along the ground
  ctx.fillRect(Math.round(pos.x) - 3, Math.round(pos.y) + 5, 6, 2);
  ctx.save();
  ctx.translate(Math.round(pos.x), Math.round(pos.y - pos.height) + bob);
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

function drawBanner(now) {
  const t = (now - bannerAt) / BANNER_MS;
  if (t < 0 || t > 1) return;
  ctx.globalAlpha = Math.min(1, t * 8, (1 - t) * 5);
  ctx.fillStyle = 'rgba(20, 16, 31, 0.8)';
  ctx.fillRect(0, 70, WIDTH, 24);
  ctx.fillStyle = '#ffd23f';
  ctx.font = '8px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`Day ${day}`, WIDTH / 2, 86);
  ctx.globalAlpha = 1;
}

function draw(now) {
  ctx.drawImage(background, 0, 0);
  if (meadow && (state === 'over' || state === 'demo')) drawFlowers();
  if (meadow) {
    drawReports();
    drawPins(now);
  }
  if (meadow && showMind && state !== 'demo') drawMind();
  atlas.draw(ctx, 'hive-hives/player-0', HIVES.player.x - 11, HIVES.player.y - 14);
  atlas.draw(ctx, 'hive-hives/rival-0', HIVES.rival.x - 11, HIVES.rival.y - 14);
  bees.forEach((bee) => drawBee(bee, now));
  drawDrops(now);
  drawBanner(now);
}

function loop(now) {
  if (state === 'demo' && !reducedMotion.matches) playDemo(now);
  if (state === 'flying' || state === 'over' || state === 'demo') updateFlights(now);
  draw(now);
  requestAnimationFrame(loop);
}

loadAtlas(GAME)
  .then((loaded) => {
    atlas = loaded;
    background = buildBackground();
    newGame();
    state = 'demo';
    requestAnimationFrame(loop);
  })
  .catch(() => page.showError('Could not load the game art. Please reload the page.'));
