// Page plumbing shared by every game: account box, leaderboard, server banner, sound toggle, analytics session
// and the start/game-over overlay. Games keep only their own rules and drawing.
//
//   const page = createGamePage('stack-tower', { sounds: SOUNDS });
//   page.startSession();                       // when play actually begins
//   page.hideOverlay();                        // on Play
//   await page.finish({ score, title, text }); // shows the result and saves the score
import { startSession } from './playstats-sdk.js';
import { createSoundPlayer } from './sound.js';
import { describeResult, mountAccount, mountLeaderboard, mountServerStatus, mountSoundToggle } from './ui.js';

const COUNT_MS = 700;

export function createGamePage(game, { sounds }) {
  const el = (id) => document.getElementById(id);
  mountAccount(el('account'));
  mountServerStatus(el('server-status'));
  mountSoundToggle(el('sound'));
  const leaderboard = mountLeaderboard(el('leaderboard'), game);
  const sfx = createSoundPlayer(sounds);
  let session = null;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  /** Counts the result up to the score; ends on it at once for people who prefer less motion. */
  function countUp(score) {
    const startedAt = performance.now();
    const tick = (now) => {
      const t = reducedMotion.matches ? 1 : Math.min(1, Math.max(0, now - startedAt) / COUNT_MS);
      el('overlay-score').textContent = Math.round(score * (1 - (1 - t) ** 3));
      if (t < 1) requestAnimationFrame(tick);
    };
    tick(startedAt);
  }

  // Leaving mid-game counts as a drop-off in the analytics funnel
  window.addEventListener('pagehide', () => {
    if (session?.active) session.quit();
  });

  return {
    el,
    sfx,
    /** Media query: games keep their demo still and skip shakes when it matches. */
    reducedMotion,

    /** Starts the analytics session (sends the "start" event the server measures the score against). */
    startSession() {
      session = startSession(game);
      return session;
    },

    /** Hides the start/result overlay; blurs Play so Space and Enter go to the game, not the hidden button. */
    hideOverlay() {
      el('overlay').hidden = true;
      el('play').blur();
    },

    /** Replaces the overlay text with an error and hides Play (e.g. when the art can't be loaded). */
    showError(message) {
      el('overlay-text').textContent = message;
      el('play').hidden = true;
    },

    /**
     * Ends the game: fills in the result overlay, shows it after `delayMs` (so the last move can be seen),
     * then saves the score. Resolves with the save result once Play is enabled again.
     */
    async finish({ score, title, text, delayMs = 0, onShown = () => {} }) {
      el('overlay-title').textContent = title;
      el('overlay-text').textContent = text;
      el('overlay-score').hidden = false;
      el('overlay-score').textContent = '';
      el('overlay-result').textContent = 'Saving…';
      el('overlay-result').classList.remove('best');
      el('play').textContent = 'Play again';
      el('play').disabled = true;
      setTimeout(() => {
        el('overlay').hidden = false;
        countUp(score);
        onShown();
      }, delayMs);

      const result = await session.finish(score);
      el('overlay-result').textContent = describeResult(result);
      el('overlay-result').classList.toggle('best', Boolean(result.personalBest));
      el('play').disabled = false;
      if (result.saved) leaderboard.refresh();
      return result;
    },
  };
}
