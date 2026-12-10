import assert from 'node:assert/strict';
import { afterEach, it } from 'node:test';
import { watchGame } from './playstats-sdk.js';

/** Minimal stand-in for the browser's EventSource. */
class FakeEventSource {
  static last;
  listeners = {};
  closed = false;
  constructor(url) {
    this.url = url;
    FakeEventSource.last = this;
  }
  addEventListener(name, listener) {
    this.listeners[name] = listener;
  }
  emit(name, data) {
    this.listeners[name]?.({ data });
  }
  close() {
    this.closed = true;
  }
}

afterEach(() => {
  delete globalThis.EventSource;
});

it('watchGame delivers parsed events and reports the connection state', () => {
  globalThis.EventSource = FakeEventSource;
  const scores = [];
  const states = [];
  const stop = watchGame('stack tower', { score: (data) => scores.push(data) }, (up) => states.push(up));
  const source = FakeEventSource.last;

  assert.match(source.url, /\/api\/games\/stack%20tower\/live$/);
  source.onopen();
  source.emit('score', '{"username":"ada","score":7}');
  source.emit('score', 'not json'); // ignored
  source.onerror();
  assert.deepEqual(scores, [{ username: 'ada', score: 7 }]);
  assert.deepEqual(states, [true, false]);

  stop();
  assert.equal(source.closed, true);
});

it('watchGame is a no-op where EventSource is missing', () => {
  const stop = watchGame('stack-tower', {});
  assert.equal(typeof stop, 'function');
  stop();
});
