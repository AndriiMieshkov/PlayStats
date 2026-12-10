import assert from 'node:assert/strict';
import { it } from 'node:test';
import { describeResult, escapeHtml, throttle } from './ui.js';

it('escapes HTML special characters', () => {
  assert.equal(escapeHtml('<img src=x onerror="a()">&\''), '&lt;img src=x onerror=&quot;a()&quot;&gt;&amp;&#39;');
});

it('describes every score result', () => {
  assert.equal(describeResult({ saved: true, personalBest: true }), 'New personal best!');
  assert.equal(describeResult({ saved: true, personalBest: false }), 'Score saved.');
  assert.equal(describeResult({ saved: false, reason: 'not-logged-in' }), 'Log in to save your score.');
  assert.equal(describeResult({ saved: false, reason: 'offline' }), 'Server unreachable, score not saved.');
  assert.equal(describeResult({ saved: false, reason: 'rejected', message: 'Too fast' }), 'Score not saved: Too fast');
});

it('throttle runs at most once per window, even under a steady stream of calls', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let runs = 0;
  const fn = throttle(() => runs++, 1000);
  for (let ms = 0; ms < 3000; ms += 100) {
    fn();
    t.mock.timers.tick(100);
  }
  assert.equal(runs, 3); // 30 calls in 3 s → 3 runs
  t.mock.timers.tick(1000);
  assert.equal(runs, 3); // nothing pending once calls stop
});
