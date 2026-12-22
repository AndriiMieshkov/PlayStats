import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createRng } from '../shared/rng.js';
import {
  GRAVITY, JUMP_SPEED, OBSTACLES, PLAYER, STEP, autopilot, createRun, metres, score, skyAt, speedAt, step,
} from './logic.js';

const IDLE = { jump: false, slide: false };

/** Plays until the run ends or `seconds` pass. */
function play(run, seconds, input) {
  const events = [];
  for (let t = 0; t < seconds && !run.over; t += STEP) events.push(...step(run, input(run, t)));
  return events;
}

const emptyRun = () => ({ ...createRun(1), obstacles: [], grains: [], builtTo: Infinity });

describe('course', () => {
  it('is the same for the same seed and different for another', () => {
    const layout = (seed) => createRun(seed).obstacles.map((o) => [o.kind, o.x]);
    assert.deepEqual(layout(7), layout(7));
    assert.notDeepEqual(layout(7), layout(8));
  });

  it('can always be survived: the autopilot runs two minutes on 60 courses, even with sloppy timing', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const wobble = createRng(seed + 1000);
      let late = 0;
      let next = null;
      const run = createRun(seed);
      play(run, 120, () => {
        const ahead = run.obstacles.find((o) => o.x + o.w > run.distance);
        if (ahead !== next) {
          next = ahead;
          late = (wobble() - 0.5) * 0.12; // up to 60 ms early or late
        }
        return autopilot(run, late);
      });
      assert.ok(!run.over, `seed ${seed} ended at ${metres(run)} m on ${next?.kind}`);
    }
  });

  it('uses every obstacle, and introduces them one by one', () => {
    const seen = new Map();
    for (let seed = 1; seed <= 10; seed++) {
      const run = createRun(seed);
      play(run, 40, () => {
        for (const o of run.obstacles) seen.set(o.kind, Math.min(seen.get(o.kind) ?? Infinity, o.x / 10));
        return autopilot(run);
      });
    }
    assert.deepEqual([...seen.keys()].sort(), Object.keys(OBSTACLES).sort());
    for (const [kind, first] of seen) assert.ok(first >= OBSTACLES[kind].from, `${kind} at ${first} m`);
  });

  it('stops a player who does nothing', () => {
    const run = createRun(3);
    assert.ok(play(run, 30, () => IDLE).includes('crash'));
  });
});

describe('moves', () => {
  it('a held jump clears the tallest ground obstacle; a tap makes a lower hop', () => {
    const peak = (heldFor) => {
      const run = emptyRun();
      let top = 0;
      play(run, 1, (_, t) => { top = Math.max(top, run.y); return { jump: t < heldFor, slide: false }; });
      return top;
    };
    const full = JUMP_SPEED ** 2 / (2 * GRAVITY);
    assert.ok(Math.abs(peak(1) - full) < 2);
    assert.ok(peak(1) > OBSTACLES.pot.h * 2);
    assert.ok(peak(0.03) < full * 0.5);
  });

  it('holding jump does not bounce, but a press just before landing counts', () => {
    const run = emptyRun();
    assert.equal(play(run, 2, () => ({ jump: true, slide: false })).filter((e) => e === 'jump').length, 1);
    const early = emptyRun();
    const events = play(early, 1, (_, t) => ({ jump: t < 0.3 || (t > 0.52 && t < 0.7), slide: false }));
    assert.equal(events.filter((e) => e === 'jump').length, 2);
  });

  it('only a sliding beetle fits under the spider', () => {
    assert.ok(PLAYER.slideH < OBSTACLES.spider.bottom && PLAYER.h > OBSTACLES.spider.bottom);
  });

  it('slide in the air drops quickly and lands in a slide', () => {
    const run = emptyRun();
    const events = play(run, 0.4, (_, t) => ({ jump: t < 0.2, slide: t >= 0.2 }));
    assert.deepEqual(events, ['jump', 'land', 'slide']);
    assert.ok(run.sliding);
  });
});

describe('score', () => {
  it('counts metres plus pollen and stays far below the server limit of 100 points per second', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const run = createRun(seed);
      play(run, 120, () => autopilot(run));
      assert.equal(score(run), metres(run) + run.pollen * 10);
      assert.ok(run.pollen > 50, 'the safe path collects pollen');
      assert.ok(score(run) / 120 < 60, `${score(run) / 120} points/s`);
    }
  });

  it('speed rises to a limit', () => {
    assert.equal(speedAt(0), 105);
    assert.ok(speedAt(5000) > speedAt(1000));
    assert.equal(speedAt(1e6), 195);
  });
});

it('the sky goes dusk → night → dawn and fades between them', () => {
  assert.deepEqual(skyAt(0), { from: 'dusk', to: 'night', mix: 0 });
  assert.equal(skyAt(455).mix, 0.5);
  assert.equal(skyAt(700).from, 'night');
  assert.equal(skyAt(1200).from, 'dawn');
  assert.equal(skyAt(1500).from, 'dusk');
});
