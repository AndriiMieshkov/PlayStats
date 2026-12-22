// Dodge Runner: a beetle courier runs through the garden from dusk to dawn. Rules and the course live in
// logic.js and advance in fixed steps, so the game plays the same on every screen; this file draws it.
import { loadAtlas } from '../shared/assets.js';
import { createGamePage } from '../shared/game-page.js';
import { setupPixelCanvas, spot } from '../shared/pixel.js';
import {
  PLAYER, PLAYER_X, PROGRESS_EVERY, SOUNDS, STEP, VIEW_W, autopilot, createRun, metres, score, skyAt, speedAt, step,
} from './logic.js';

const W = VIEW_W;
const FREEZE_MS = 700; // how long the crash stays visible before the result
const LAYER_W = 256;
const LAYERS = [
  { frame: 'garden-layers/hills-0', up: 78, speed: 0.08 },
  { frame: 'garden-layers/trees-0', up: 70, speed: 0.2 },
  { frame: 'garden-layers/bed-0', up: 58, speed: 0.45 },
];
const LIGHT = { dusk: [27, 20, 51, 0.4], night: [16, 14, 52, 0.55], dawn: [70, 30, 70, 0.32] }; // tint over trees and flowers
const STARS = Array.from({ length: 40 }, (_, i) => ({ x: Math.floor(spot(i, 1) * W), y: Math.floor(spot(i, 2) * 74), phase: i }));

const canvas = document.getElementById('game');
const phone = matchMedia('(max-width: 600px)'); // phones get a taller picture, with the same view of the course
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const page = createGamePage('dodge-runner', { sounds: SOUNDS });
const { el, sfx } = page;

let ctx;
let H;
let groundY;
let garden;
let sprites;

let state = 'demo'; // 'demo' | 'playing' | 'paused' | 'crashed'
let run = newRun();
let session;
let particles = [];
let clock = 0;      // animation time in seconds
let shakeUntil = 0;
let lastFrame = 0;
let unspent = 0;    // time not yet simulated

function newRun() {
  return createRun(crypto.getRandomValues(new Uint32Array(1))[0]);
}

function resize() {
  H = phone.matches ? 190 : 132;
  groundY = H - 24;
  ctx = setupPixelCanvas(canvas, W, H);
}

// ---------- input ----------

const KEYS = { Space: 'jump', ArrowUp: 'jump', KeyW: 'jump', ArrowDown: 'slide', KeyS: 'slide' };
const held = { jump: new Set(), slide: new Set() }; // which keys and fingers hold each button
const tapped = { jump: false, slide: false };       // pressed since the last step, even if already let go

function press(action, source) {
  held[action].add(source);
  tapped[action] = true;
}

function release(source) {
  held.jump.delete(source);
  held.slide.delete(source);
}

function releaseAll() {
  for (const action of ['jump', 'slide']) {
    held[action].clear();
    tapped[action] = false;
  }
}

function readInput() {
  const input = { jump: held.jump.size > 0 || tapped.jump, slide: held.slide.size > 0 || tapped.slide };
  tapped.jump = false;
  tapped.slide = false;
  return input;
}

window.addEventListener('keydown', (event) => {
  if (state !== 'playing') return;
  if (event.code === 'KeyP' || event.code === 'Escape') {
    pause();
    return;
  }
  const action = KEYS[event.code];
  if (!action) return;
  event.preventDefault(); // no page scrolling
  if (!event.repeat) press(action, event.code);
});
window.addEventListener('keyup', (event) => release(event.code));

canvas.addEventListener('pointerdown', (event) => {
  if (state !== 'playing') return;
  const box = canvas.getBoundingClientRect();
  const leftHalf = event.clientX < box.left + box.width / 2;
  press(event.pointerType !== 'mouse' && leftHalf ? 'slide' : 'jump', event.pointerId);
});
for (const type of ['pointerup', 'pointercancel']) {
  window.addEventListener(type, (event) => release(event.pointerId));
}
canvas.addEventListener('contextmenu', (event) => event.preventDefault()); // long presses are for playing
window.addEventListener('blur', releaseAll);

// ---------- game flow ----------

function play() {
  sfx.play('button');
  releaseAll();
  unspent = 0;
  if (state !== 'paused') {
    run = newRun();
    particles = [];
    session = page.startSession();
    updateHud();
  }
  state = 'playing';
  page.hideOverlay();
}

function pause() {
  if (state !== 'playing') return;
  state = 'paused';
  releaseAll();
  el('overlay-title').textContent = 'Paused';
  el('overlay-text').textContent = 'Take your time, the post can wait.';
  el('overlay-score').hidden = true;
  el('overlay-result').textContent = '';
  el('play').textContent = 'Continue';
  el('overlay').hidden = false;
  el('play').focus();
}

document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

function crash() {
  state = 'crashed';
  if (!reducedMotion.matches) shakeUntil = clock + 0.25;
  const grains = `${run.pollen} ${run.pollen === 1 ? 'grain' : 'grains'} of pollen`;
  page.finish({
    score: score(run),
    title: 'Post delayed!',
    text: `${metres(run)} m and ${grains}.`,
    delayMs: FREEZE_MS,
  });
}

function updateHud() {
  el('metres').textContent = metres(run);
  el('pollen').textContent = run.pollen;
  el('score').textContent = score(run);
}

function simulate(input) {
  const events = step(run, input);
  for (const event of events) {
    if (state === 'playing') sfx.play(event);
    if (event === 'land' || event === 'jump') puff(5, PLAYER_X + 7, 0, '#c88a5a');
    if (event === 'pollen') puff(6, PLAYER_X + 12, run.y + 8, '#fff07a');
    if (event === 'crash') puff(14, PLAYER_X + 14, run.y + 8, '#ffffff');
  }
  if (run.sliding && Math.random() < 0.12) puff(1, PLAYER_X, 0, '#c88a5a');
  if (!run.over) return;
  if (state === 'playing') crash();
  else run = newRun(); // the demo starts over
}

function puff(count, x, y, color) {
  for (let i = 0; i < count; i++) {
    particles.push({ x, y, vx: (Math.random() - 0.7) * 70, vy: Math.random() * 70, life: 0.25 + Math.random() * 0.25, color });
  }
}

// ---------- drawing ----------

function tile(atlas, frame, width, offset, y) {
  for (let x = -Math.floor(offset % width); x < W; x += width) atlas.draw(ctx, frame, x, y);
}

const frameOf = (count, perSecond) => Math.floor(clock * perSecond) % count;

function drawScenery() {
  const sky = skyAt(metres(run));
  const skyY = H - 190;
  tile(sprites, `runner-sky/${sky.from}-0`, 16, 0, skyY);
  if (sky.mix > 0) {
    ctx.globalAlpha = sky.mix;
    tile(sprites, `runner-sky/${sky.to}-0`, 16, 0, skyY);
    ctx.globalAlpha = 1;
  }

  const night = (sky.from === 'night' ? 1 - sky.mix : 0) + (sky.to === 'night' ? sky.mix : 0);
  if (night > 0) {
    ctx.globalAlpha = night;
    for (const star of STARS) {
      ctx.fillStyle = Math.sin(clock * 1.5 + star.phase) > 0 ? '#ffffff' : '#a99bc2';
      ctx.fillRect(star.x, star.y, 1, 1);
    }
    garden.draw(ctx, 'garden-props/moon-0', W - 62, Math.round(4 + (1 - night) * 30));
    ctx.globalAlpha = 1;
  }

  const drift = (x, speed) => Math.round(((x - run.distance * speed) % (W + 48) + W + 48) % (W + 48)) - 48;
  garden.draw(ctx, 'garden-props/cloud1-0', drift(150, 0.03), H - 134);
  garden.draw(ctx, 'garden-props/cloud2-0', drift(40, 0.02), H - 144);

  for (const layer of LAYERS) tile(garden, layer.frame, LAYER_W, run.distance * layer.speed, groundY - layer.up);

  // Dim the flowers and trees so the path, and everything to dodge or collect, stands out
  const a = LIGHT[sky.from];
  const b = LIGHT[sky.to];
  const [red, green, blue, alpha] = a.map((value, i) => value + (b[i] - value) * sky.mix);
  const shade = ctx.createLinearGradient(0, groundY - 70, 0, groundY - 16);
  shade.addColorStop(0, `rgba(${red}, ${green}, ${blue}, ${alpha / 3})`);
  shade.addColorStop(1, `rgba(${red}, ${green}, ${blue}, ${alpha})`);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, groundY);
  tile(sprites, 'runner-ground/path-0', 64, run.distance, groundY);
}

const DRAW = {
  spider(x) {
    ctx.fillStyle = '#d9a3ff';
    ctx.fillRect(Math.round(x), 0, 1, groundY - 18);
    sprites.draw(ctx, `runner-flyers/spider-${frameOf(2, 5)}`, Math.round(x) - 12, groundY - 25);
  },
  wasp(x) {
    sprites.draw(ctx, `runner-flyers/wasp-${frameOf(2, 18)}`, Math.round(x) - 12, groundY - 28);
  },
  thing(x, kind) {
    sprites.draw(ctx, `runner-things/${kind}-0`, Math.round(x) - 16, groundY - 23);
  },
};

function drawBeetle() {
  let pose = `run-${frameOf(4, speedAt(run.distance) / 8)}`;
  if (run.over) pose = 'crash-0';
  else if (run.y > 0) pose = `jump-${frameOf(2, 20)}`;
  else if (run.sliding) pose = `slide-${frameOf(2, 12)}`;
  // A small shadow shows how high the beetle is
  const shadow = Math.max(4, 16 - Math.round(run.y / 4));
  ctx.fillStyle = 'rgba(20, 16, 31, 0.35)';
  ctx.fillRect(PLAYER_X + PLAYER.w / 2 - shadow / 2, groundY + 1, shadow, 2);
  sprites.draw(ctx, `runner-beetle/${pose}`, PLAYER_X + PLAYER.w / 2 - 14, Math.round(groundY - 23 - run.y));
}

function draw() {
  ctx.save();
  if (clock < shakeUntil) ctx.translate(Math.round(Math.sin(clock * 90) * 2), Math.round(Math.cos(clock * 70) * 2));
  drawScenery();
  const screenX = (x) => x - run.distance + PLAYER_X;
  for (const grain of run.grains) {
    const bob = Math.round(Math.sin(clock * 4 + grain.x) * 1.4);
    sprites.draw(ctx, `runner-pollen/pollen-${frameOf(4, 10)}`, Math.round(screenX(grain.x)) - 5, groundY - grain.y - 6 + bob);
  }
  for (const obstacle of run.obstacles) {
    (DRAW[obstacle.kind] ?? DRAW.thing)(screenX(obstacle.x + obstacle.w / 2), obstacle.kind);
  }
  drawBeetle();
  for (const p of particles) {
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x), Math.round(groundY - p.y), p.life > 0.25 ? 2 : 1, p.life > 0.25 ? 2 : 1);
  }
  ctx.restore();
}

function moveParticles(dt) {
  for (const p of particles) {
    p.x += p.vx * dt;
    p.y = Math.max(0, p.y + p.vy * dt);
    p.vy -= 220 * dt;
    p.life -= dt;
  }
  particles = particles.filter((p) => p.life > 0);
}

function frame(now) {
  requestAnimationFrame(frame);
  // The first frame can be stamped before init() ended (dt < 0); a hiccup slows the game down, never skips ahead
  const dt = Math.min(Math.max(0, now - lastFrame) / 1000, 0.1);
  lastFrame = now;
  const demo = state === 'demo' && !reducedMotion.matches;
  if (state !== 'paused' && (state !== 'demo' || demo)) clock += dt;

  if (state === 'playing' || demo) {
    unspent += dt;
    while (unspent >= STEP) {
      unspent -= STEP;
      simulate(state === 'playing' ? readInput() : autopilot(run));
      if (state === 'crashed') break;
    }
  }
  if (state === 'playing') {
    session.progress(Math.floor(metres(run) / PROGRESS_EVERY));
    updateHud();
  }
  if (state !== 'paused') moveParticles(dt);
  draw();
}

async function init() {
  resize();
  phone.addEventListener('change', resize);
  try {
    [garden, sprites] = await Promise.all([loadAtlas('garden'), loadAtlas('dodge-runner')]);
  } catch {
    page.showError('The game art could not be loaded. Please reload the page.');
    return;
  }
  el('play').addEventListener('click', play);
  lastFrame = performance.now();
  requestAnimationFrame(frame);
}

init();
