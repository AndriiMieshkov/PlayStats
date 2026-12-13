// Game hub: lists games from the API (falls back to the built-in list while the server wakes up).
import { getGames } from './shared/playstats-sdk.js';
import { escapeHtml, mountAccount, mountServerStatus } from './shared/ui.js';

// Games that have a page in this folder; others from the API show as "coming soon"
const PLAYABLE = {
  'stack-tower': { name: 'Stack Tower', description: 'Tap at the right moment to stack blocks as high as you can.' },
  'memory-flip': { name: 'Memory Flip', description: 'Flip cards and match all the pairs as fast as possible.' },
  'hive-mind': { name: 'Hive Mind', description: 'Out-forage a rival hive that thinks with the Bees Algorithm.' },
  'queen-bees': { name: 'Queen Bees', description: 'One queen per row, column and flower bed, and no two queens may touch.' },
};

const list = document.getElementById('games');

function render(games) {
  list.innerHTML = games.map((game) => {
    const playable = game.slug in PLAYABLE;
    return `
      <a class="game-card ${playable ? '' : 'soon'}" href="${playable ? `./${game.slug}/` : '#'}">
        <h2>${escapeHtml(game.name)}</h2>
        <p>${escapeHtml(playable ? game.description : 'Coming soon')}</p>
      </a>`;
  }).join('');
}

// Show the built-in list right away; replace it with the server's list once it answers
render(Object.entries(PLAYABLE).map(([slug, game]) => ({ slug, ...game })));
mountAccount(document.getElementById('account'));
mountServerStatus(document.getElementById('server-status')).then((up) => {
  if (up) getGames().then(render).catch(() => {});
});
