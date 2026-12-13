// Hive Mind rules and the rival hive's brain: the Bees Algorithm (Pham et al., 2005), a swarm-intelligence
// optimisation method modelled on honey-bee foraging. Kept free of DOM/canvas code so it can be unit-tested.
//
// The meadow is a function to maximise (nectar at a point). Each day a hive sends a few bees:
//   - scouts sample random points,
//   - the best known sites get foragers that search a neighbourhood around them,
//   - a site that stops improving has its neighbourhood shrunk, and is abandoned after `stagnationLimit` days.
// Unlike the textbook (static) version, the meadow depletes as bees harvest it and new patches bloom during the
// week, so sites go stale and the hive has to keep moving.
//
// A fair fight: both hives see only what bees report (the nectar they bring home, never the flowers), both fly at
// the same time, and both watch each other's bees. Balance is checked in logic.test.js with simulated players: a
// random clicker almost always loses, a sensible search wins about half the time, careful play wins most games.

export const WIDTH = 144;
export const HEIGHT = 192;
export const DAYS = 7;
export const BEES_PER_DAY = 5;
/** Total nectar on a meadow over the whole week. Scores can't exceed it; the server allows up to 1000 (V8). */
export const TOTAL_NECTAR = 900;
/** Patches in bloom on day 1, and how much of the nectar they hold; the rest blooms one patch a day from day 2. */
export const FIRST_PATCHES = 4;
export const LATE_PATCHES = 6;
export const FIRST_SHARE = 0.5;
/** Share of the reachable nectar one bee takes. */
export const HARVEST_RATE = 0.35;

/** Where bees can land (the hives sit below this strip). */
export const FIELD = { left: 6, right: WIDTH - 6, top: 6, bottom: 156 };
export const HIVES = { player: { x: 26, y: 176 }, rival: { x: WIDTH - 26, y: 176 } };

/** Interaction sounds (synthesised, see shared/sound.js). */
export const SOUNDS = ['button', 'buzz', 'nectar', 'empty'];

// ---------- randomness ----------

/** Small seeded PRNG (mulberry32) so meadows and hive decisions are reproducible in tests. */
export function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const between = (rng, min, max) => min + rng() * (max - min);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function randomPoint(rng) {
  return { x: between(rng, FIELD.left, FIELD.right), y: between(rng, FIELD.top, FIELD.bottom) };
}

// ---------- meadow ----------

/**
 * A meadow of flower patches. Richness varies a lot (a few rich patches, several poor ones) so finding and
 * exploiting the best patch matters. FIRST_PATCHES bloom on day 1 with FIRST_SHARE of the nectar; the others
 * bloom one a day from day 2 (`bloomDay`), so camping on one find loses to exploring. Amounts add up to exactly
 * TOTAL_NECTAR. The meadow starts on day 1; call setDay() as the week goes on.
 */
export function createMeadow(rng) {
  const list = [];
  for (let i = 0; i < FIRST_PATCHES + LATE_PATCHES; i++) {
    const radius = between(rng, 12, 22);
    list.push({
      x: between(rng, FIELD.left + radius / 2, FIELD.right - radius / 2),
      y: between(rng, FIELD.top + radius / 2, FIELD.bottom - radius / 2),
      radius,
      weight: 0.15 + rng() ** 2, // squared: mostly poor patches, a few rich ones
      bloomDay: i < FIRST_PATCHES ? 1 : 2 + ((i - FIRST_PATCHES) % (DAYS - 1)),
    });
  }
  const weightOf = (first) => list.filter((p) => (p.bloomDay === 1) === first).reduce((sum, p) => sum + p.weight, 0);
  const firstWeight = weightOf(true);
  const lateWeight = weightOf(false);
  return {
    day: 1,
    patches: list.map(({ weight, ...patch }) => {
      const share = patch.bloomDay === 1 ? FIRST_SHARE / firstWeight : (1 - FIRST_SHARE) / lateWeight;
      const amount = weight * share * TOTAL_NECTAR;
      return { ...patch, amount, initial: amount };
    }),
  };
}

/** Moves the meadow to `day`: patches whose bloom day has come can be harvested. */
export function setDay(meadow, day) {
  meadow.day = day;
}

/** Patches in bloom today. */
export function blooming(meadow) {
  return meadow.patches.filter((p) => p.bloomDay <= meadow.day);
}

/** How much of a patch a bee at (x, y) can reach: 1 at the centre, smoothly falling to 0 at the edge. */
export function reach(patch, x, y) {
  const distance = Math.hypot(patch.x - x, patch.y - y);
  if (distance >= patch.radius) return 0;
  const t = distance / patch.radius;
  return (1 - t * t) ** 2;
}

/** Nectar a bee would collect at (x, y) right now (without taking it). */
export function nectarAt(meadow, x, y) {
  return blooming(meadow).reduce((sum, p) => sum + p.amount * reach(p, x, y) * HARVEST_RATE, 0);
}

/** A bee collects nectar at (x, y); the patches lose what it takes. */
export function harvest(meadow, x, y) {
  let collected = 0;
  for (const patch of blooming(meadow)) {
    const take = patch.amount * reach(patch, x, y) * HARVEST_RATE;
    patch.amount -= take;
    collected += take;
  }
  return collected;
}

/** Nectar still on the meadow, including patches that haven't bloomed yet. */
export function remainingNectar(meadow) {
  return meadow.patches.reduce((sum, p) => sum + p.amount, 0);
}

// ---------- the Bees Algorithm ----------

/**
 * With 5 bees a day: the elite site gets 2 foragers, the next site 1, and 2 scouts explore.
 * @property scouts           bees sent to random points (ns)
 * @property sites            best sites exploited each day (m)
 * @property eliteSites       how many of those are elite (e)
 * @property eliteForagers    foragers per elite site (nep)
 * @property siteForagers     foragers per other selected site (nsp)
 * @property patchSize        initial neighbourhood half-width around a site, px (ngh)
 * @property shrink           neighbourhood factor when a site doesn't improve
 * @property stagnationLimit  days without improvement before a site is abandoned (stlim)
 */
export const BEES_ALGORITHM = {
  scouts: 2,
  sites: 2,
  eliteSites: 1,
  eliteForagers: 2,
  siteForagers: 1,
  patchSize: 12,
  shrink: 0.6,
  stagnationLimit: 2,
};

export function createBeesAlgorithm(rng, params = BEES_ALGORITHM) {
  /** Known sites: { x, y, value, size, stagnation } — value is the best nectar seen there on the last visit. */
  let sites = [];

  const ranked = () => [...sites].sort((a, b) => b.value - a.value);

  return {
    get sites() {
      return ranked();
    },

    /** Today's flights: foragers around the best sites, then scouts. Each target says why it was chosen. */
    plan(bees = params.scouts + params.eliteSites * params.eliteForagers
      + (params.sites - params.eliteSites) * params.siteForagers) {
      const targets = [];
      ranked().filter((site) => site.value > 0).slice(0, params.sites).forEach((site, rank) => {
        const foragers = rank < params.eliteSites ? params.eliteForagers : params.siteForagers;
        for (let i = 0; i < foragers && targets.length < bees; i++) {
          targets.push({
            x: clamp(site.x + between(rng, -site.size, site.size), FIELD.left, FIELD.right),
            y: clamp(site.y + between(rng, -site.size, site.size), FIELD.top, FIELD.bottom),
            role: 'forager',
            site,
          });
        }
      });
      while (targets.length < bees) targets.push({ ...randomPoint(rng), role: 'scout', site: null });
      return targets;
    },

    /**
     * Learns from today's results: [{ target, amount }] in the order the plan returned. `observed` are the other
     * hive's landings ([{ x, y, amount }]): the rival watches your bees and treats them like extra scouts.
     */
    learn(results, observed = []) {
      // Foragers: a site moves to its best forager's spot if that improved on it; otherwise it shrinks and stagnates
      const bySite = new Map();
      for (const { target, amount } of results) {
        if (target.role !== 'forager') continue;
        const best = bySite.get(target.site);
        if (!best || amount > best.amount) bySite.set(target.site, { x: target.x, y: target.y, amount });
      }
      for (const [site, best] of bySite) {
        if (best.amount > site.value) {
          Object.assign(site, { x: best.x, y: best.y, value: best.amount, stagnation: 0 });
        } else {
          site.value = best.amount; // the meadow depletes, so the last visit is what counts
          site.size *= params.shrink;
          site.stagnation += 1;
        }
      }
      sites = sites.filter((site) => site.stagnation < params.stagnationLimit);

      // Scouts (and watched bees): each finding is a candidate site, unless it's inside a known site's neighbourhood
      const reports = [
        ...results.filter(({ target }) => target.role === 'scout'),
        ...observed.map(({ x, y, amount }) => ({ target: { x, y }, amount })),
      ];
      for (const { target, amount } of reports) {
        if (amount <= 0) continue;
        const overlapping = sites.find((s) => Math.hypot(s.x - target.x, s.y - target.y) < s.size);
        if (overlapping) {
          if (amount > overlapping.value) Object.assign(overlapping, { x: target.x, y: target.y, value: amount });
          continue;
        }
        sites.push({ x: target.x, y: target.y, value: amount, size: params.patchSize, stagnation: 0 });
      }
      // Remember a few runners-up beyond the m exploited sites
      sites = ranked().slice(0, params.sites + params.scouts);
    },
  };
}

/** Runs one hive for a whole game on a meadow: plans, harvests and learns each day. Returns nectar per day. */
export function simulateHive(meadow, hive, days = DAYS) {
  const perDay = [];
  for (let day = 1; day <= days; day++) {
    setDay(meadow, day);
    const targets = hive.plan(BEES_PER_DAY);
    const results = targets.map((target) => ({ target, amount: harvest(meadow, target.x, target.y) }));
    hive.learn(results);
    perDay.push(results.reduce((sum, r) => sum + r.amount, 0));
  }
  return perDay;
}

/** Final score: whole nectar units. */
export function scoreFor(totalNectar) {
  return Math.round(totalNectar);
}
