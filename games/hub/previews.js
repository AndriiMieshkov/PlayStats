// Game card art: each preview is a tiny looping scene drawn with the game's own sprites and colours.
import { loadAtlas } from '../shared/assets.js';
import { setupPixelCanvas, spot } from '../shared/pixel.js';
import { animate } from './animate.js';

const W = 160;
const H = 90;
const OUTLINE = '#1a1423';

const ease = (t) => 1 - (1 - t) ** 3;
const clamp01 = (t) => Math.max(0, Math.min(1, t));

function dots(ctx, count, color) {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) ctx.fillRect(Math.floor(spot(i, 7) * W), Math.floor(spot(i, 8) * H), 1, 1);
}

function block(ctx, x, y, w, hue) {
  ctx.fillStyle = `hsl(${hue} 70% 32%)`;
  ctx.fillRect(x, y, w, 9);
  ctx.fillStyle = `hsl(${hue} 70% 56%)`;
  ctx.fillRect(x, y, w - 1, 7);
  ctx.fillStyle = `hsl(${hue} 80% 74%)`;
  ctx.fillRect(x, y, w - 1, 1);
}

/** Blocks slide in and drop onto the tower; every fourth one overhangs and is trimmed. */
function stackTower(ctx) {
  const LOOP = 6;
  const widths = [60, 60, 54, 54, 54, 46];
  return (t) => {
    ctx.fillStyle = '#1b1433';
    ctx.fillRect(0, 0, W, H);
    dots(ctx, 26, '#6a5a94');
    const step = Math.floor(t / 1.2) % LOOP;
    const part = (t / 1.2) % 1;
    const placed = 3 + step;
    const camera = Math.max(0, placed - 5 + ease(clamp01(part * 3))) * 9;
    const top = (i) => Math.round(H - 14 - i * 9 + camera);
    ctx.fillStyle = '#2f6153';
    ctx.fillRect(0, top(0) + 9, W, 2);
    ctx.fillStyle = '#16232f';
    ctx.fillRect(0, top(0) + 11, W, H);
    for (let i = 0; i < placed; i++) {
      const w = widths[Math.min(i, 5)];
      block(ctx, 50 + (60 - w), top(i), w, 200 + i * 18);
    }
    const w = widths[Math.min(placed, 5)];
    const from = step % 2 ? W : -w;
    const home = 50 + (60 - w);
    const slide = clamp01(part / 0.75);
    const drop = ease(clamp01((part - 0.75) / 0.2));
    block(ctx, Math.round(from + (home - from) * slide), top(placed) - 14 + Math.round(14 * drop), w, 200 + placed * 18);
  };
}

/** Cards flip over one after another until every pair shows. */
function memoryFlip(ctx, atlas) {
  const ICONS = ['heart', 'star', 'gem', 'star', 'gem', 'heart'];
  const ORDER = [0, 5, 1, 3, 2, 4];
  return (t) => {
    ctx.fillStyle = '#2a1c4d';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#33235c';
    for (let y = 0; y < H; y += 8) for (let x = (y / 8 % 2) * 8; x < W; x += 16) ctx.fillRect(x, y, 8, 8);
    const now = t % 7;
    ICONS.forEach((icon, i) => {
      const start = 0.4 + ORDER.indexOf(i) * 0.6;
      const flip = clamp01((now - start) / 0.35) - clamp01((now - 6.2) / 0.35);
      const width = Math.max(2, Math.round(30 * Math.abs(Math.cos(flip * Math.PI))));
      const open = flip > 0.5;
      const matched = open && ORDER.indexOf(i) % 2 === 1 ? true : open && now > start + 0.95;
      const x = 24 + (i % 3) * 41 + Math.round((30 - width) / 2);
      const y = 5 + Math.floor(i / 3) * 42;
      ctx.fillStyle = 'rgba(20, 16, 31, 0.45)';
      ctx.fillRect(x + 2, y + 2, width, 38);
      atlas.draw(ctx, `memory-cards/${open ? (matched ? 'matched' : 'face') : 'back'}-0`, x, y, width, 38);
      if (open && width > 16) atlas.draw(ctx, `memory-icons/${icon}-0`, x + Math.round((width - 16) / 2), y + 11);
    });
  };
}

/** Both hives' bees commute between home and the flowers. */
function hiveMind(ctx, atlas) {
  const FLOWERS = [['daisy', 62, 22], ['tulip', 84, 48], ['bluebell', 98, 18], ['daisy', 74, 66], ['tulip', 48, 44], ['bluebell', 108, 60]];
  const TRIPS = [['bee', 0, 0], ['bee', 1, 0.35], ['bee', 4, 0.7], ['rival', 2, 0.15], ['rival', 5, 0.5], ['rival', 1, 0.85]];
  return (t) => {
    for (let y = 0; y < H; y += 16) for (let x = 0; x < W; x += 16) atlas.draw(ctx, 'hive-grass/grass-0', x, y);
    for (const [name, x, y] of FLOWERS) atlas.draw(ctx, `hive-flowers/${name}-0`, x, y);
    atlas.draw(ctx, 'hive-hives/player-0', 8, 34);
    atlas.draw(ctx, 'hive-hives/rival-0', 130, 34);
    for (const [team, flower, phase] of TRIPS) {
      const trip = (t / 3.2 + phase) % 1;
      const there = trip < 0.5 ? ease(clamp01(trip / 0.42)) : 1 - ease(clamp01((trip - 0.55) / 0.42));
      const home = team === 'bee' ? 14 : 134;
      const x = home + (FLOWERS[flower][1] - home) * there;
      const y = 42 + (FLOWERS[flower][2] - 45) * there - Math.sin(there * Math.PI) * 10;
      atlas.draw(ctx, `hive-bees/${team}-${Math.floor(t * 12) % 2}`, Math.round(x), Math.round(y));
    }
  };
}

/** A real solved 6×6 board: marks appear, then the queens land. */
function queenBees(ctx, atlas) {
  const BOARD = ['AABBBB', 'AAABCB', 'DAACCC', 'DDEECC', 'DFFEEE', 'FFFFEE'];
  const QUEENS = [1, 3, 5, 0, 4, 2]; // column in each row
  const COLORS = { A: '#ffb35c', B: '#a8f29a', C: '#b3f4ff', D: '#d9a3ff', E: '#fff07a', F: '#ff7b7b' };
  const CELL = 15;
  return (t) => {
    ctx.fillStyle = '#16232f';
    ctx.fillRect(0, 0, W, H);
    dots(ctx, 30, '#2f6153');
    const left = (W - CELL * 6) / 2;
    const now = t % 7;
    const shown = Math.floor(clamp01((now - 0.3) / 3.6) * 6);
    BOARD.forEach((row, r) => [...row].forEach((bed, c) => {
      const x = left + c * CELL;
      const y = r * CELL;
      ctx.fillStyle = COLORS[bed];
      ctx.fillRect(x, y, CELL, CELL);
      ctx.fillStyle = OUTLINE;
      if (r > 0 && BOARD[r - 1][c] !== bed) ctx.fillRect(x, y, CELL, 1);
      if (c > 0 && row[c - 1] !== bed) ctx.fillRect(x, y, 1, CELL);
      if (r < shown && QUEENS[r] !== c) {
        ctx.fillStyle = 'rgba(26, 20, 35, 0.35)';
        for (const d of [-1, 0, 1]) {
          ctx.fillRect(x + 7 + d, y + 7 + d, 1, 1);
          ctx.fillRect(x + 7 + d, y + 7 - d, 1, 1);
        }
      }
    }));
    ctx.fillStyle = OUTLINE;
    ctx.fillRect(left - 2, 0, 2, H);
    ctx.fillRect(left + CELL * 6, 0, 2, H);
    for (let r = 0; r < shown; r++) {
      const landed = clamp01((now - 0.3 - (r + 1) * 0.6) / 0.2);
      const hop = now > 4.4 ? Math.max(0, Math.sin((now - 4.4) * 9 - r * 0.7)) * 3 * clamp01((6.2 - now) / 0.6) : 0;
      atlas.draw(ctx, 'queen-bees/queen-0', left + QUEENS[r] * CELL, Math.round(r * CELL + 1 - (1 - landed) * 5 - hop));
    }
  };
}

/** The beetle runs on the spot while the garden scrolls by; it hops over what comes and slides under the spider. */
function dodgeRunner(ctx, garden, runner) {
  const GROUND = H - 18;
  const SPEED = 62;
  const LAP = 330;
  const COURSE = [['mushroom', 70], ['spider', 180], ['pot', 280]];
  const tile = (atlas, frame, width, offset, y) => {
    for (let x = -Math.round(offset % width); x < W; x += width) atlas.draw(ctx, frame, x, y);
  };
  return (t) => {
    const at = t * SPEED;
    tile(runner, 'runner-sky/dusk-0', 16, 0, H - 190);
    tile(garden, 'garden-layers/hills-0', 256, at * 0.1, GROUND - 78);
    tile(garden, 'garden-layers/trees-0', 256, at * 0.25, GROUND - 70);
    tile(garden, 'garden-layers/bed-0', 256, at * 0.5, GROUND - 58);
    tile(runner, 'runner-ground/path-0', 64, at, GROUND);
    let lift = 0;
    let pose = `run-${Math.floor(t * 14) % 4}`;
    for (const [kind, spotX] of COURSE) {
      const x = ((spotX - at) % LAP + LAP) % LAP - 40; // 0 = left edge
      const near = (x - 40) / SPEED; // seconds until it meets the beetle
      if (kind === 'spider') {
        ctx.fillStyle = '#a99bc2';
        ctx.fillRect(Math.round(x), 0, 1, GROUND - 18);
        runner.draw(ctx, `runner-flyers/spider-${Math.floor(t * 5) % 2}`, Math.round(x) - 12, GROUND - 25);
        if (Math.abs(near) < 0.4) pose = `slide-${Math.floor(t * 12) % 2}`;
      } else {
        runner.draw(ctx, `runner-things/${kind}-0`, Math.round(x) - 16, GROUND - 23);
        if (Math.abs(near) < 0.34) {
          lift = 38 * (1 - (near / 0.34) ** 2);
          pose = `jump-${Math.floor(t * 20) % 2}`;
        }
        const above = Math.round(x) - 5;
        if (near > 0) runner.draw(ctx, `runner-pollen/pollen-${Math.floor(t * 10) % 4}`, above, GROUND - 56);
      }
    }
    runner.draw(ctx, `runner-beetle/${pose}`, 26, Math.round(GROUND - 23 - lift));
  };
}

const SCENES = {
  'dodge-runner': { scene: dodgeRunner, atlases: ['garden', 'dodge-runner'], still: 0.35 },
  'stack-tower': { scene: stackTower, still: 5 },
  'memory-flip': { scene: memoryFlip, atlases: ['memory-flip'], still: 3.2 },
  'hive-mind': { scene: hiveMind, atlases: ['hive-mind'], still: 1.1 },
  'queen-bees': { scene: queenBees, atlases: ['queen-bees'], still: 4.2 },
};

/** Draws the still picture and plays the scene while the card is hovered or focused (always, on touch screens). */
export async function mountPreview(card, slug) {
  const { scene, atlases = [], still } = SCENES[slug];
  const canvas = card.querySelector('canvas');
  const ctx = setupPixelCanvas(canvas, W, H);
  const draw = scene(ctx, ...await Promise.all(atlases.map(loadAtlas)));
  const touch = matchMedia('(hover: none)').matches;
  const animation = animate(canvas, draw, { startAt: still, playing: touch });
  if (touch) return;
  for (const event of ['pointerenter', 'focus']) card.addEventListener(event, () => animation.setPlaying(true));
  for (const event of ['pointerleave', 'blur']) card.addEventListener(event, () => animation.setPlaying(false));
}
