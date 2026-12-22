import assert from 'node:assert/strict';
import { afterEach, it, mock } from 'node:test';
import { newSessionId, startSession, watchGame } from './playstats-sdk.js';

/** Minimal stand-in for the browser's EventSource. */
class FakeEventSource {
  static CLOSED = 2;
  static last;
  readyState = 1;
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

const realFetch = globalThis.fetch;

afterEach(() => {
  delete globalThis.EventSource;
  globalThis.fetch = realFetch;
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

it('Queen Bees boards are requested after the start event, for this session', async () => {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, method: init.method, body: init.body && JSON.parse(init.body) });
    const body = url.endsWith('/solution') ? { points: 700, runComplete: false } : { board: 1, size: 6 };
    return new Response(JSON.stringify(body), { status: 200 });
  };
  const session = startSession('queen-bees');

  assert.deepEqual(await session.board(1), { board: 1, size: 6 });
  assert.equal((await session.solveBoard(1, [1, 3, 5, 0, 2, 4])).points, 700);

  const [start, board, solution] = calls;
  assert.equal(start.body.type, 'start');
  const path = `/api/games/queen-bees/sessions/${start.body.sessionId}/boards/1`;
  assert.ok(board.url.endsWith(path), board.url);
  assert.equal(board.method, 'POST');
  assert.ok(solution.url.endsWith(`${path}/solution`));
  assert.deepEqual(solution.body, { queens: [1, 3, 5, 0, 2, 4] });
});

it('Queen Bees board errors reach the game', async () => {
  globalThis.fetch = async (url) => (url.endsWith('/events')
    ? new Response(null, { status: 202 })
    : new Response(JSON.stringify({ detail: 'Solve board 1 first' }), { status: 409 }));
  const session = startSession('queen-bees');
  await assert.rejects(session.board(2), { status: 409, detail: 'Solve board 1 first' });
});

it('makes valid session ids without crypto.randomUUID (plain http on a local network)', () => {
  const native = crypto.randomUUID;
  Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
  try {
    const ids = Array.from({ length: 50 }, newSessionId);
    for (const id of ids) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.equal(new Set(ids).size, 50);
  } finally {
    Object.defineProperty(crypto, 'randomUUID', { value: native, configurable: true });
  }
});

it('opens the live stream again after the server refused it', () => {
  globalThis.EventSource = FakeEventSource;
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const stop = watchGame('hive-mind', {});
    const refused = FakeEventSource.last;
    refused.readyState = FakeEventSource.CLOSED;
    refused.onerror();
    mock.timers.tick(10_000);
    assert.notEqual(FakeEventSource.last, refused);
    stop();
    assert.ok(FakeEventSource.last.closed);
  } finally {
    mock.timers.reset();
  }
});
