// PlayStats SDK: auth, play sessions (analytics events + score submission) and leaderboards.
//
//   import { auth, startSession, getLeaderboard } from '../shared/playstats-sdk.js';
//   const session = startSession('stack-tower');   // sends "start"
//   session.progress(2);                            // level/stage reached
//   const result = await session.finish(score);    // sends "finish", submits score if logged in
//   const stop = watchGame('stack-tower', { score: (e) => … });  // live updates (Server-Sent Events)
//
// Analytics calls never throw: a game must keep working when the server is down or asleep. The exception is
// Queen Bees, whose boards come from the server (session.board / session.solveBoard throw ApiError).

import { API_URL } from '../config.js';

const TOKEN_KEY = 'playstats.auth';
const LIVE_RETRY_MS = 10_000;

export class ApiError extends Error {
  constructor(status, detail) {
    super(detail);
    this.status = status;
    this.detail = detail;
  }
}

// ---------- storage (can be unavailable in private mode) ----------

function readAuth() {
  try {
    const saved = JSON.parse(localStorage.getItem(TOKEN_KEY));
    if (saved && new Date(saved.expiresAt) > new Date()) return saved;
  } catch { /* ignore */ }
  return null;
}

function writeAuth(value) {
  try {
    if (value) localStorage.setItem(TOKEN_KEY, JSON.stringify(value));
    else localStorage.removeItem(TOKEN_KEY);
  } catch { /* ignore */ }
}

// ---------- HTTP ----------

async function request(path, { method = 'GET', body, token, keepalive = false } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(API_URL + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      keepalive,
    });
  } catch {
    throw new ApiError(0, 'Server unreachable');
  }

  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* non-JSON error page */ }
  if (!response.ok) {
    throw new ApiError(response.status, data?.detail ?? response.statusText ?? 'Request failed');
  }
  return data;
}

// ---------- auth ----------

const listeners = new Set();
let current = readAuth();

function setAuth(value) {
  current = value;
  writeAuth(value);
  listeners.forEach((listener) => listener(auth.player()));
}

export const auth = {
  /** @returns {{id:number, username:string}|null} */
  player: () => (current ? current.player : null),

  isLoggedIn: () => current !== null && new Date(current.expiresAt) > new Date(),

  async register(username, email, password) {
    setAuth(await request('/api/auth/register', { method: 'POST', body: { username, email, password } }));
    return auth.player();
  },

  async login(username, password) {
    setAuth(await request('/api/auth/login', { method: 'POST', body: { username, password } }));
    return auth.player();
  },

  logout: () => setAuth(null),

  /** Calls listener(player|null) whenever the login state changes. Returns an unsubscribe function. */
  onChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

function token() {
  if (current && !auth.isLoggedIn()) setAuth(null); // expired
  return current?.token;
}

// ---------- server wake-up ----------

/**
 * Pings /api/health until the server answers. Free hosting puts the backend to sleep, so the first
 * request can take 30–60 s. onWaiting() is called once if the server doesn't answer quickly.
 * @returns {Promise<boolean>} whether the server is up
 */
export async function wakeServer({ onWaiting = () => {}, timeoutMs = 90_000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  let waiting = false;
  const notifyWaiting = () => {
    if (!waiting) onWaiting();
    waiting = true;
  };
  const waitingTimer = setTimeout(notifyWaiting, 1500);
  try {
    while (Date.now() < deadline) {
      try {
        await request('/api/health');
        return true;
      } catch {
        notifyWaiting();
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
    }
    return false;
  } finally {
    clearTimeout(waitingTimer);
  }
}

// ---------- games & leaderboards ----------

export const getGames = () => request('/api/games');

/** @param {'all'|'week'} period */
export const getLeaderboard = (game, period = 'all', limit = 10) =>
  request(`/api/games/${encodeURIComponent(game)}/leaderboard?period=${period}&limit=${limit}`);

// ---------- live updates ----------

/**
 * Subscribes to a game's live events (Server-Sent Events): `score` {username, score}, `activity` {type} and
 * `leaderboard` {}. The browser reconnects by itself after errors; onStatus(connected) reports the state.
 * @param {Record<string, (data: object) => void>} handlers by event name
 * @returns {() => void} closes the stream
 */
export function watchGame(game, handlers, onStatus = () => {}) {
  if (typeof EventSource === 'undefined') return () => {};
  let source;
  let timer;

  function open() {
    source = new EventSource(`${API_URL}/api/games/${encodeURIComponent(game)}/live`);
    source.onopen = () => onStatus(true);
    source.onerror = () => {
      onStatus(false);
      // The browser reconnects after a lost connection, but gives up when the server refuses (429): try again
      if (source.readyState === EventSource.CLOSED) timer = setTimeout(open, LIVE_RETRY_MS);
    };
    for (const [name, handler] of Object.entries(handlers)) {
      source.addEventListener(name, (event) => {
        let data;
        try { data = JSON.parse(event.data); } catch { return; } // ignore malformed events
        handler(data);
      });
    }
  }

  open();
  return () => {
    clearTimeout(timer);
    source.close();
  };
}

// ---------- play sessions ----------

async function sendEvent(game, body, keepalive = false) {
  const path = `/api/games/${encodeURIComponent(game)}/events`;
  try {
    await request(path, { method: 'POST', body, token: token(), keepalive });
  } catch (error) {
    if (error.status === 401) {
      // Token rejected (e.g. server secret changed): forget it and record the event anonymously
      setAuth(null);
      await request(path, { method: 'POST', body, keepalive }).catch(() => {});
    }
    // Analytics is best-effort; anything else is ignored
  }
}

/** Random UUID (v4). crypto.randomUUID only exists on HTTPS and localhost, not when testing over a LAN address. */
export function newSessionId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

/**
 * Result of {@link Session#finish}:
 *   { saved: true, personalBest: boolean }
 *   { saved: false, reason: 'not-logged-in' | 'zero' | 'rejected' | 'offline', message?: string }
 */
class Session {
  #game;
  #id = newSessionId();
  #ended = false;
  #lastStep = 0;
  #started;

  constructor(game) {
    this.#game = game;
    // The score is only accepted if the server saw this start event, so keep a handle on it
    this.#started = sendEvent(game, { sessionId: this.#id, type: 'start' });
  }

  get active() {
    return !this.#ended;
  }

  /** Report the level/stage reached (1, 2, 3…). Repeated or lower steps are ignored. */
  progress(step) {
    if (this.#ended || step <= this.#lastStep) return;
    this.#lastStep = step;
    sendEvent(this.#game, { sessionId: this.#id, type: 'progress', step });
  }

  /**
   * End the session with a final score. Submits it if the player is logged in.
   * The server measures the play time from this session's "start" event, so no duration is sent.
   */
  async finish(score) {
    if (this.#ended) return { saved: false, reason: 'rejected', message: 'Session already ended' };
    this.#ended = true;
    sendEvent(this.#game, { sessionId: this.#id, type: 'finish' });

    if (!auth.isLoggedIn()) return { saved: false, reason: 'not-logged-in' };
    if (score <= 0) return { saved: false, reason: 'zero' };
    await this.#started;
    try {
      const saved = await request(`/api/games/${encodeURIComponent(this.#game)}/scores`, {
        method: 'POST',
        body: { score, sessionId: this.#id },
        token: token(),
      });
      return { saved: true, personalBest: saved.personalBest };
    } catch (error) {
      if (error.status === 401) setAuth(null);
      return { saved: false, reason: error.status === 0 ? 'offline' : 'rejected', message: error.detail };
    }
  }

  /**
   * Queen Bees: board n of this session's run, generated by the server ({ board, boards, size, regions, … }).
   * Asking again returns the same board. Throws ApiError (e.g. status 0 when the server is unreachable).
   */
  async board(n) {
    await this.#started; // the server only issues boards to sessions it saw start
    return request(this.#boardPath(n), { method: 'POST', token: token() });
  }

  /**
   * Queen Bees: submits a solved board (the queen's column in each row). The server checks and times it:
   * resolves with { points, timeMs, totalPoints, runComplete }; once complete, finish(totalPoints) saves the run.
   */
  solveBoard(n, queens) {
    return request(`${this.#boardPath(n)}/solution`, { method: 'POST', body: { queens }, token: token() });
  }

  #boardPath(n) {
    return `/api/games/${encodeURIComponent(this.#game)}/sessions/${this.#id}/boards/${n}`;
  }

  /** Player left before finishing (drop-off). Safe to call from a pagehide handler. */
  quit() {
    if (this.#ended) return;
    this.#ended = true;
    sendEvent(this.#game, { sessionId: this.#id, type: 'quit' }, true);
  }
}

export function startSession(game) {
  return new Session(game);
}
