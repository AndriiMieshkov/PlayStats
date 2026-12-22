// Shared page UI: server status, login/register box and leaderboard.
import { auth, getLeaderboard, wakeServer, watchGame } from './playstats-sdk.js';
import { isMuted, onMuteChange, setMuted } from './sound.js';

/** Escapes text for safe use inside innerHTML templates. */
export const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Shows "Waking the server…" while a sleeping backend starts. Resolves to whether it is up. */
export async function mountServerStatus(element) {
  element.hidden = true;
  const up = await wakeServer({
    onWaiting: () => {
      element.hidden = false;
      element.className = 'status status-waiting';
      element.textContent = 'Waking the server… (free hosting sleeps when idle, this can take up to a minute)';
    },
  });
  if (up) {
    element.hidden = true;
  } else {
    element.hidden = false;
    element.className = 'status status-error';
    element.textContent = 'Server unavailable. You can still play, but scores won\'t be saved.';
  }
  return up;
}

/** Login / register / logged-in box. */
export function mountAccount(element) {
  let mode = 'login';

  function render() {
    const player = auth.player();
    if (player) {
      element.innerHTML = `
        <p>Playing as <strong>${escapeHtml(player.username)}</strong></p>
        <button type="button" class="btn btn-small" data-action="logout">Log out</button>`;
      return;
    }
    const isRegister = mode === 'register';
    element.innerHTML = `
      <div class="tabs">
        <button type="button" class="tab ${isRegister ? '' : 'active'}" data-mode="login">Log in</button>
        <button type="button" class="tab ${isRegister ? 'active' : ''}" data-mode="register">Sign up</button>
      </div>
      <form class="form">
        <input name="username" aria-label="Username" placeholder="Username" autocomplete="username" required minlength="3" maxlength="32">
        ${isRegister ? '<input name="email" type="email" aria-label="Email" placeholder="Email" autocomplete="email" required>' : ''}
        <input name="password" type="password" aria-label="Password" placeholder="Password" required
          autocomplete="${isRegister ? 'new-password' : 'current-password'}" ${isRegister ? 'minlength="8"' : ''}>
        <button class="btn" type="submit">${isRegister ? 'Create account' : 'Log in'}</button>
        <p class="form-error" role="alert"></p>
      </form>
      <p class="hint">Log in to save scores to the leaderboard.</p>`;
  }

  element.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.action === 'logout') auth.logout();
    if (button.dataset.mode) {
      mode = button.dataset.mode;
      render();
    }
  });

  element.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    const data = Object.fromEntries(new FormData(form));
    const error = form.querySelector('.form-error');
    const submit = form.querySelector('button[type="submit"]');
    error.textContent = '';
    submit.disabled = true;
    try {
      if (mode === 'register') await auth.register(data.username, data.email, data.password);
      else await auth.login(data.username, data.password);
    } catch (e) {
      error.textContent = e.detail || 'Something went wrong';
      submit.disabled = false;
    }
  });

  auth.onChange(render);
  render();
}

/**
 * Runs fn at most once per `ms`: the first call schedules it and later calls in that window join it.
 * Live events can arrive in bursts (or be spammed), so reloads triggered by them stay at a fixed rate.
 */
export function throttle(fn, ms) {
  let timer = null;
  return () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      fn();
    }, ms);
  };
}

/** Leaderboard with All time / This week tabs that updates live. Returns { refresh }. */
export function mountLeaderboard(element, game) {
  let period = 'all';

  async function refresh() {
    const list = element.querySelector('.board');
    try {
      const board = await getLeaderboard(game, period, 10);
      const me = auth.player()?.username.toLowerCase();
      list.innerHTML = board.entries.length
        ? board.entries
            .map((e) => `
              <li class="${e.username.toLowerCase() === me ? 'me' : ''}">
                <span class="rank">${e.rank}</span>
                <span class="name">${escapeHtml(e.username)}</span>
                <span class="score">${e.score}</span>
              </li>`)
            .join('')
        : '<li class="empty">No scores yet. Be the first!</li>';
    } catch {
      list.innerHTML = '<li class="empty">Leaderboard unavailable</li>';
    }
  }

  element.innerHTML = `
    <h2>Leaderboard <span class="live" hidden title="Updates as players score">live</span></h2>
    <div class="tabs">
      <button type="button" class="tab active" data-period="all">All time</button>
      <button type="button" class="tab" data-period="week">This week</button>
    </div>
    <ol class="board"><li class="empty">Loading…</li></ol>`;

  element.addEventListener('click', (event) => {
    const button = event.target.closest('[data-period]');
    if (!button) return;
    period = button.dataset.period;
    element.querySelectorAll('[data-period]').forEach((b) => b.classList.toggle('active', b === button));
    refresh();
  });

  auth.onChange(refresh);
  refresh();
  const refreshSoon = throttle(refresh, 1000);
  const liveBadge = element.querySelector('.live');
  watchGame(game, { score: refreshSoon, leaderboard: refreshSoon }, (connected) => {
    liveBadge.hidden = !connected;
  });
  return { refresh };
}

/** Human-readable text for a Session.finish() result. */
export function describeResult(result) {
  if (result.saved) return result.personalBest ? 'New personal best!' : 'Score saved.';
  switch (result.reason) {
    case 'not-logged-in': return 'Log in to save your score.';
    case 'zero': return 'No score to save.';
    case 'offline': return 'Server unreachable, score not saved.';
    default: return `Score not saved: ${result.message}`;
  }
}

/** Sound on/off button; the setting is shared by all games and remembered in this browser. */
export function mountSoundToggle(button) {
  const render = (muted) => {
    button.textContent = muted ? 'Sound: off' : 'Sound: on';
    button.setAttribute('aria-pressed', String(!muted));
  };
  button.addEventListener('click', () => setMuted(!isMuted()));
  onMuteChange(render);
  render(isMuted());
}
