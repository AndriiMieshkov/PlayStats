import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createRng } from './rng.js';

it('repeats for the same seed and stays in [0, 1)', () => {
  const [a, b, other] = [createRng(42), createRng(42), createRng(43)];
  const values = Array.from({ length: 1000 }, a);
  assert.deepEqual(values, Array.from({ length: 1000 }, b));
  assert.notEqual(values[0], other());
  assert.ok(values.every((v) => v >= 0 && v < 1));
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  assert.ok(Math.abs(mean - 0.5) < 0.05, `mean ${mean}`);
});
