import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MIN_SCORE, createDeck, scoreFor } from './logic.js';

// Server-side plausibility limits for memory-flip (V5 migration)
const SERVER = { maxScore: 5000, minSeconds: 8, maxPerSecond: 600 };

describe('scoreFor', () => {
  it('drops with time and misses', () => {
    assert.equal(scoreFor(20, 0), 4000);
    assert.equal(scoreFor(20, 4), 3800);
  });

  it('never goes below the minimum', () => {
    assert.equal(scoreFor(500, 50), MIN_SCORE);
  });

  it('stays within the server limits for any honest run', () => {
    for (let seconds = SERVER.minSeconds; seconds <= 200; seconds += 0.5) {
      for (const misses of [0, 3, 10]) {
        const score = scoreFor(seconds, misses);
        assert.ok(score <= SERVER.maxScore, `max score at ${seconds}s`);
        assert.ok(score / seconds <= SERVER.maxPerSecond, `rate at ${seconds}s, ${misses} misses`);
      }
    }
  });
});

describe('createDeck', () => {
  it('contains every icon exactly twice', () => {
    const icons = ['a', 'b', 'c', 'd'];
    const deck = createDeck(icons);
    assert.equal(deck.length, 8);
    for (const icon of icons) assert.equal(deck.filter((c) => c === icon).length, 2);
  });

  it('is shuffled by the given random source', () => {
    const icons = ['a', 'b', 'c'];
    const noSwap = createDeck(icons, () => 0.999);
    assert.deepEqual(noSwap, ['a', 'b', 'c', 'a', 'b', 'c']);
    assert.notDeepEqual(createDeck(icons, () => 0), noSwap);
  });
});
