// Dodge Runner rules, kept free of DOM/canvas code so they can be unit-tested.
// Units are canvas pixels and seconds. x grows to the right along the course, y grows upwards from the ground.

export const VIEW_W = 232;           // how much of the course fits on screen
export const PLAYER_X = 44;          // where the beetle stays on screen
export const PLAYER = { w: 14, h: 15, slideH: 8 };
export const GRAVITY = 1000;
export const JUMP_SPEED = 300;       // a full jump: 45 px high, 0.6 s long
export const HOP_SPEED = 130;        // letting go early cuts the climb to this
export const FAST_FALL = 380;
export const JUMP_BUFFER = 0.12;     // a press this long before landing still jumps
export const PX_PER_METRE = 10;
export const POLLEN_POINTS = 10;
export const MAX_SCORE = 100_000;    // server limit
export const PROGRESS_EVERY = 250;   // metres per analytics "progress" step
export const STEP = 1 / 120;         // simulation step

const AIR_TIME = (2 * JUMP_SPEED) / GRAVITY;

/** Interaction sounds (synthesised, see shared/sound.js). */
export const SOUNDS = ['button', 'jump', 'slide', 'land', 'pollen', 'crash'];

/**
 * Hit boxes are a little smaller than the art, so near misses feel fair. `from`: metre where a kind first shows up.
 * Kinds with `slide` hang so low that only a sliding beetle fits under them.
 */
export const OBSTACLES = {
  mushroom: { w: 11, h: 11, bottom: 0, from: 0 },
  pot: { w: 14, h: 16, bottom: 0, from: 40 },
  spider: { w: 10, h: 90, bottom: 10, from: 80, slide: true },
  bramble: { w: 24, h: 10, bottom: 0, from: 150 },
  wasp: { w: 14, h: 10, bottom: 11, from: 260, slide: true, speed: 25 },
};

/** Small seeded random generator (mulberry32): the same seed always builds the same course. */
export function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Running speed (px/s) after `distance` px: quick to learn, hard to master. */
export function speedAt(distance) {
  return Math.min(195, 105 + distance / 130);
}

export const metres = (run) => Math.floor(run.distance / PX_PER_METRE);
export const score = (run) => Math.min(MAX_SCORE, metres(run) + run.pollen * POLLEN_POINTS);

export function createRun(seed) {
  const run = {
    rng: createRng(seed),
    distance: 0, // course x of the beetle's left edge
    y: 0,
    vy: 0,
    sliding: false,
    buffer: 0,
    held: false,
    pollen: 0,
    over: false,
    obstacles: [],
    grains: [],
    builtTo: VIEW_W + 60, // a clear run-up
  };
  build(run);
  return run;
}

/** Extends the course past the right edge of the screen. */
function build(run) {
  while (run.builtTo < run.distance + VIEW_W + 120) {
    const { rng } = run;
    const kinds = Object.keys(OBSTACLES).filter((kind) => OBSTACLES[kind].from * PX_PER_METRE <= run.builtTo);
    const kind = kinds[Math.floor(rng() * kinds.length)];
    const shape = OBSTACLES[kind];
    // Always room to land and react before the next obstacle, however fast the beetle is
    const speed = speedAt(run.builtTo);
    const ease = Math.max(0, 1 - run.builtTo / 12_000);
    const pause = 0.32 + 0.25 * ease + rng() * (0.6 + 0.3 * ease);
    const head = shape.speed ? 40 : 0; // it flies towards the player
    const x = run.builtTo + speed * (AIR_TIME + pause) + head;

    // Pollen shows the way: an arc over a jump, a low row under a slide, sometimes a row in the gap
    const middle = x + shape.w / 2;
    if (shape.slide) {
      for (const dx of [-14, 0, 14]) run.grains.push({ x: middle + dx, y: 4 });
    } else {
      for (const [dt, y] of [[-0.12, 40], [0, 47], [0.12, 40]]) run.grains.push({ x: middle + dt * speed, y });
    }
    if (pause > 0.85) {
      const start = run.builtTo + speed * 0.45;
      for (let i = 0; i < 3; i++) run.grains.push({ x: start + i * 12, y: 8 });
    }
    run.obstacles.push({ kind, x, ...shape });
    run.builtTo = x + shape.w;
  }
}

/** The beetle's hit box on the course. */
export function playerBox(run) {
  return { x: run.distance, y: run.y, w: PLAYER.w, h: run.sliding ? PLAYER.slideH : PLAYER.h };
}

const overlaps = (a, x, y, w, h) => a.x < x + w && a.x + a.w > x && a.y < y + h && a.y + a.h > y;

/**
 * Advances the run by one STEP.
 * @param {{ jump: boolean, slide: boolean }} input buttons held right now
 * @returns {string[]} what happened: 'jump' | 'slide' | 'land' | 'pollen' | 'crash'
 */
export function step(run, input) {
  if (run.over) return [];
  const events = [];
  const speed = speedAt(run.distance);
  run.distance += speed * STEP;

  run.buffer = input.jump && !run.held ? JUMP_BUFFER : Math.max(0, run.buffer - STEP);
  run.held = input.jump;

  const grounded = run.y === 0 && run.vy === 0;
  if (grounded && run.buffer > 0) {
    run.vy = JUMP_SPEED;
    run.buffer = 0;
    run.sliding = false;
    events.push('jump');
  } else if (grounded) {
    if (input.slide && !run.sliding) events.push('slide');
    run.sliding = input.slide;
  }

  if (run.y > 0 || run.vy > 0) {
    if (!input.jump && run.vy > HOP_SPEED) run.vy = HOP_SPEED;
    if (input.slide && !input.jump) run.vy = Math.min(run.vy, -FAST_FALL);
    run.vy -= GRAVITY * STEP;
    run.y += run.vy * STEP;
    if (run.y <= 0) {
      run.y = 0;
      run.vy = 0;
      events.push('land');
    }
  }

  build(run);
  const box = playerBox(run);
  for (const obstacle of run.obstacles) {
    if (obstacle.speed && obstacle.x < run.distance + VIEW_W - PLAYER_X) obstacle.x -= obstacle.speed * STEP;
    if (overlaps(box, obstacle.x, obstacle.bottom, obstacle.w, obstacle.h)) {
      run.over = true;
      events.push('crash');
      return events;
    }
  }
  run.grains = run.grains.filter((grain) => {
    if (overlaps(box, grain.x - 5, grain.y - 5, 10, 10)) {
      run.pollen++;
      events.push('pollen');
      return false;
    }
    return grain.x > run.distance - PLAYER_X - 10;
  });
  run.obstacles = run.obstacles.filter((obstacle) => obstacle.x + obstacle.w > run.distance - PLAYER_X - 20);
  return events;
}

/**
 * Buttons a careful player would hold right now. Plays behind the start screen, and proves in the tests that
 * every course can be survived. `late` shifts its reactions by some seconds.
 */
export function autopilot(run, late = 0) {
  const next = run.obstacles.find((obstacle) => obstacle.x + obstacle.w > run.distance);
  if (!next) return { jump: false, slide: false };
  const speed = speedAt(run.distance) + (next.speed ?? 0);
  if (next.slide) {
    return { jump: false, slide: (next.x - run.distance - PLAYER.w) / speed < 0.12 - late };
  }
  // Be at the top of the jump when the middles meet
  const untilMiddle = (next.x + next.w / 2 - run.distance - PLAYER.w / 2) / speed;
  return { jump: untilMiddle <= AIR_TIME / 2 - late, slide: false };
}

const PHASES = ['dusk', 'night', 'dawn'];
const PHASE_LENGTH = 500; // metres
const FADE = 90;

/** Time of day: `mix` goes from 0 to 1 while `from` fades into `to`. */
export function skyAt(distanceInMetres) {
  const index = Math.floor(distanceInMetres / PHASE_LENGTH);
  const into = distanceInMetres - index * PHASE_LENGTH;
  return {
    from: PHASES[index % PHASES.length],
    to: PHASES[(index + 1) % PHASES.length],
    mix: Math.max(0, (into - (PHASE_LENGTH - FADE)) / FADE),
  };
}
