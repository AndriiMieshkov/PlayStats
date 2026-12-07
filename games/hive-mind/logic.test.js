import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BEES_ALGORITHM, BEES_PER_DAY, FIELD, TOTAL_NECTAR, createBeesAlgorithm, createMeadow, createRng, harvest,
  nectarAt, randomPoint, remainingNectar, scoreFor, simulateHive,
} from './logic.js';

const sum = (values) => values.reduce((a, b) => a + b, 0);

/** Baseline: a "hive" that only ever scouts at random. */
function randomHive(rng) {
  return { plan: (bees) => Array.from({ length: bees }, () => ({ ...randomPoint(rng), role: 'scout' })), learn() {} };
}

describe('meadow', () => {
  it('is reproducible from a seed and holds exactly the total nectar', () => {
    const a = createMeadow(createRng(42));
    const b = createMeadow(createRng(42));
    assert.deepEqual(a, b);
    assert.ok(Math.abs(remainingNectar(a) - TOTAL_NECTAR) < 1e-9);
    for (const p of a.patches) {
      assert.ok(p.x >= FIELD.left && p.x <= FIELD.right && p.y >= FIELD.top && p.y <= FIELD.bottom);
    }
  });

  it('depletes: repeated harvests at one spot give less and less', () => {
    const meadow = createMeadow(createRng(7));
    const rich = [...meadow.patches].sort((a, b) => b.amount - a.amount)[0];
    const takes = [1, 2, 3, 4].map(() => harvest(meadow, rich.x, rich.y));
    for (let i = 1; i < takes.length; i++) assert.ok(takes[i] < takes[i - 1]);
    assert.ok(Math.abs(remainingNectar(meadow) + sum(takes) - TOTAL_NECTAR) < 1e-9, 'nothing created or lost');
  });

  it('nectarAt predicts a harvest without taking anything', () => {
    const meadow = createMeadow(createRng(3));
    const p = meadow.patches[0];
    const predicted = nectarAt(meadow, p.x, p.y);
    assert.ok(Math.abs(remainingNectar(meadow) - TOTAL_NECTAR) < 1e-9);
    assert.ok(Math.abs(harvest(meadow, p.x, p.y) - predicted) < 1e-9);
  });

  it('a whole game can never score more than the meadow holds (server limit 1000)', () => {
    const meadow = createMeadow(createRng(11));
    // Greedy upper bound: hammer the best point every flight
    let total = 0;
    for (let i = 0; i < 2 * 7 * BEES_PER_DAY; i++) {
      const best = [...meadow.patches].sort((a, b) => b.amount - a.amount)[0];
      total += harvest(meadow, best.x, best.y);
    }
    assert.ok(scoreFor(total) <= TOTAL_NECTAR && TOTAL_NECTAR <= 1000);
  });
});

describe('Bees Algorithm', () => {
  it('sends elite and site foragers plus scouts, as configured', () => {
    const hive = createBeesAlgorithm(createRng(1));
    assert.deepEqual(hive.plan(5).map((t) => t.role), ['scout', 'scout', 'scout', 'scout', 'scout'], 'day 1: no sites yet');

    // Teach it two sites, then check tomorrow's plan
    hive.learn([
      { target: { x: 30, y: 40, role: 'scout' }, amount: 50 },
      { target: { x: 100, y: 120, role: 'scout' }, amount: 20 },
    ]);
    const plan = hive.plan(5);
    const roles = plan.map((t) => t.role);
    assert.deepEqual(roles, ['forager', 'forager', 'forager', 'scout', 'scout']);
    assert.equal(plan[0].site.value, 50, 'elite site first');
    assert.equal(plan[2].site.value, 20, 'then the next best site');
    for (const t of plan.slice(0, 2)) {
      assert.ok(Math.abs(t.x - 30) <= BEES_ALGORITHM.patchSize && Math.abs(t.y - 40) <= BEES_ALGORITHM.patchSize,
        'foragers search the neighbourhood');
    }
  });

  it('moves a site to a better spot found by its foragers', () => {
    const hive = createBeesAlgorithm(createRng(2));
    hive.learn([{ target: { x: 50, y: 50, role: 'scout' }, amount: 10 }]);
    const [site] = hive.sites;
    hive.learn([{ target: { x: 55, y: 48, role: 'forager', site }, amount: 25 }]);
    assert.deepEqual([site.x, site.y, site.value, site.stagnation], [55, 48, 25, 0]);
  });

  it('shrinks a stagnating neighbourhood and abandons the site after the limit', () => {
    const hive = createBeesAlgorithm(createRng(3));
    hive.learn([{ target: { x: 50, y: 50, role: 'scout' }, amount: 10 }]);
    const [site] = hive.sites;
    hive.learn([{ target: { x: 52, y: 50, role: 'forager', site }, amount: 6 }]);
    assert.equal(site.size, BEES_ALGORITHM.patchSize * BEES_ALGORITHM.shrink);
    assert.equal(site.stagnation, 1);
    hive.learn([{ target: { x: 51, y: 50, role: 'forager', site }, amount: 3 }]);
    assert.equal(hive.sites.includes(site), false, 'abandoned after 2 days without improvement');
  });

  it('exploits a good find: once a scout lands on the richest patch, foragers drain most of it', () => {
    let drained = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const meadow = createMeadow(createRng(seed));
      const richest = [...meadow.patches].sort((a, b) => b.initial - a.initial)[0];
      const hive = createBeesAlgorithm(createRng(seed * 31));
      // Day 1: a scout lands off-centre on the richest patch
      const spot = { x: richest.x + richest.radius * 0.4, y: richest.y, role: 'scout' };
      hive.learn([{ target: spot, amount: harvest(meadow, spot.x, spot.y) }]);
      simulateHive(meadow, hive, 6);
      drained += 1 - richest.amount / richest.initial;
    }
    assert.ok(drained / 30 > 0.55, `drained only ${(100 * drained / 30).toFixed(0)}% of the richest patch`);
  });

  it('collects clearly more nectar than random scouting over many meadows', () => {
    let algorithm = 0;
    let random = 0;
    for (let seed = 1; seed <= 30; seed++) {
      algorithm += sum(simulateHive(createMeadow(createRng(seed)), createBeesAlgorithm(createRng(seed + 1000))));
      random += sum(simulateHive(createMeadow(createRng(seed)), randomHive(createRng(seed + 2000))));
    }
    assert.ok(algorithm > random * 1.5, `algorithm ${algorithm.toFixed(0)} vs random ${random.toFixed(0)}`);
  });

  it('is deterministic for a given seed', () => {
    const run = () => simulateHive(createMeadow(createRng(5)), createBeesAlgorithm(createRng(6)));
    assert.deepEqual(run(), run());
  });
});
