import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createRng } from '../shared/rng.js';
import {
  BEES_ALGORITHM, BEES_PER_DAY, DAYS, FIELD, FIRST_PATCHES, FIRST_SHARE, LATE_PATCHES, TOTAL_NECTAR, blooming,
  createBeesAlgorithm, createMeadow, harvest, nectarAt, randomPoint, remainingNectar, scoreFor, setDay,
  simulateHive,
} from './logic.js';

const sum = (values) => values.reduce((a, b) => a + b, 0);
const richestInBloom = (meadow) => [...blooming(meadow)].sort((a, b) => b.amount - a.amount)[0];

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

  it('blooms in stages: some patches on day 1, one more each day after', () => {
    const meadow = createMeadow(createRng(9));
    assert.equal(meadow.patches.length, FIRST_PATCHES + LATE_PATCHES);
    assert.equal(blooming(meadow).length, FIRST_PATCHES);
    assert.ok(Math.abs(sum(blooming(meadow).map((p) => p.amount)) - FIRST_SHARE * TOTAL_NECTAR) < 1e-9);
    setDay(meadow, 2);
    assert.equal(blooming(meadow).length, FIRST_PATCHES + 1);
    setDay(meadow, DAYS);
    assert.equal(blooming(meadow).length, FIRST_PATCHES + LATE_PATCHES);
  });

  it('a patch that has not bloomed yet gives nothing', () => {
    const meadow = createMeadow(createRng(9));
    const late = meadow.patches.find((p) => p.bloomDay > 1);
    // Only count the late patch: sample its centre after removing day-1 patches that overlap it
    const overlaps = blooming(meadow).some((p) => Math.hypot(p.x - late.x, p.y - late.y) < p.radius);
    if (!overlaps) assert.equal(nectarAt(meadow, late.x, late.y), 0);
    setDay(meadow, late.bloomDay);
    assert.ok(nectarAt(meadow, late.x, late.y) > 0);
  });

  it('depletes: repeated harvests at one spot give less and less', () => {
    const meadow = createMeadow(createRng(7));
    const rich = richestInBloom(meadow);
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
    // Greedy upper bound: both hives' flights all hammer the best point in bloom
    let total = 0;
    for (let day = 1; day <= DAYS; day++) {
      setDay(meadow, day);
      for (let i = 0; i < 2 * BEES_PER_DAY; i++) {
        const best = richestInBloom(meadow);
        total += harvest(meadow, best.x, best.y);
      }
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
      const richest = [...blooming(meadow)].sort((a, b) => b.initial - a.initial)[0];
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

  it('watches the other hive: its finds become candidate sites', () => {
    const hive = createBeesAlgorithm(createRng(4));
    hive.learn([], [{ x: 70, y: 90, amount: 30 }, { x: 10, y: 10, amount: 0 }]);
    assert.deepEqual(hive.sites.map((s) => [s.x, s.y, s.value]), [[70, 90, 30]], 'empty landings are ignored');
    assert.equal(hive.plan(5)[0].role, 'forager', 'and it forages there next day');
  });

  it('is deterministic for a given seed', () => {
    const run = () => simulateHive(createMeadow(createRng(5)), createBeesAlgorithm(createRng(6)));
    assert.deepEqual(run(), run());
  });
});

// ---------- balance: simulated players against the rival ----------

/**
 * One week as the game plays it: both hives choose their 5 targets without seeing the other's, bees land in turn
 * (who lands first alternates), the rival learns from its own bees and watches yours, and the player sees only the
 * nectar its own bees bring home. Returns { player, rival } nectar.
 */
function playWeek(seed, makePlayer) {
  const meadow = createMeadow(createRng(seed));
  const rival = createBeesAlgorithm(createRng(seed + 7));
  const player = makePlayer(createRng(seed + 13));
  const totals = { player: 0, rival: 0 };
  for (let day = 1; day <= DAYS; day++) {
    setDay(meadow, day);
    const mine = player.plan(meadow);
    const theirs = rival.plan(BEES_PER_DAY);
    const myResults = [];
    const theirResults = [];
    for (let i = 0; i < BEES_PER_DAY; i++) {
      const land = {
        player: () => myResults.push({ ...mine[i], amount: harvest(meadow, mine[i].x, mine[i].y) }),
        rival: () => theirResults.push({ target: theirs[i], amount: harvest(meadow, theirs[i].x, theirs[i].y) }),
      };
      const order = (i + day) % 2 ? ['player', 'rival'] : ['rival', 'player'];
      order.forEach((team) => land[team]());
    }
    totals.player += sum(myResults.map((r) => r.amount));
    totals.rival += sum(theirResults.map((r) => r.amount));
    rival.learn(theirResults, myResults);
    player.report(meadow, myResults);
  }
  return totals;
}

/** Taps anywhere. */
const randomClicker = (rng) => ({ plan: () => Array.from({ length: BEES_PER_DAY }, () => randomPoint(rng)), report() {} });

/** Sensible play on the reports alone: keeps its best recent spot, searches 4 bees around it and scouts with 1. */
function searcher(rng) {
  const JITTER = 8;
  let best = null;
  const near = (v, min, max) => Math.min(max, Math.max(min, v + (rng() * 2 - 1) * JITTER));
  return {
    plan: () => Array.from({ length: BEES_PER_DAY }, (_, i) => (best && i < 4
      ? { x: near(best.x, FIELD.left, FIELD.right), y: near(best.y, FIELD.top, FIELD.bottom) }
      : randomPoint(rng))),
    report(meadow, results) {
      if (best) {
        const around = results.filter((r) => Math.hypot(r.x - best.x, r.y - best.y) <= JITTER * 1.5);
        if (around.length) best.amount = Math.max(...around.map((r) => r.amount));
      }
      const top = [...results].sort((a, b) => b.amount - a.amount)[0];
      if (top.amount > 2 && (!best || top.amount >= best.amount)) best = { ...top };
      if (best && best.amount < 2) best = null;
    },
  };
}

/** Upper bound on skill: once a bee hits a patch, it knows that patch's exact centre. */
function expert(rng) {
  const known = new Set();
  return {
    plan() {
      const best = [...known].filter((p) => p.amount > 3).sort((a, b) => b.amount - a.amount)[0];
      return Array.from({ length: BEES_PER_DAY }, (_, i) => (best && i < 4 ? { x: best.x, y: best.y } : randomPoint(rng)));
    },
    report(meadow, results) {
      for (const r of results) {
        if (r.amount > 1) blooming(meadow).filter((p) => Math.hypot(p.x - r.x, p.y - r.y) < p.radius).forEach((p) => known.add(p));
      }
    },
  };
}

function winRate(makePlayer, games = 200) {
  let wins = 0;
  for (let seed = 1; seed <= games; seed++) {
    const { player, rival } = playWeek(seed, makePlayer);
    if (player > rival) wins += 1;
  }
  return wins / games;
}

describe('balance', () => {
  it('random tapping loses almost every game', () => {
    const rate = winRate(randomClicker);
    assert.ok(rate < 0.15, `random clicker won ${(rate * 100).toFixed(0)}%`);
  });

  it('a sensible search on the reports is an even fight', () => {
    const rate = winRate(searcher);
    assert.ok(rate > 0.25 && rate < 0.65, `searcher won ${(rate * 100).toFixed(0)}%`);
  });

  it('careful play wins most games, but not all', () => {
    const rate = winRate(expert);
    assert.ok(rate > 0.6 && rate < 0.95, `expert won ${(rate * 100).toFixed(0)}%`);
  });
});
