// Arcade home: the garden scene, one card per game with its best score, and the account box.
import { DASHBOARD_URL } from '../config.js';
import { auth, getLeaderboard } from '../shared/playstats-sdk.js';
import { escapeHtml, mountAccount, mountServerStatus } from '../shared/ui.js';
import { mountGarden } from './garden.js';
import { mountPreview } from './previews.js';

const GAMES = [
  { slug: 'dodge-runner', name: 'Dodge Runner', kind: 'Reflex', text: 'Run through the garden from dusk to dawn. Jump the brambles, slide under the spiders and gather pollen on the way.' },
  { slug: 'queen-bees', name: 'Queen Bees', kind: 'Logic', text: 'Seat one queen in every row, column and flower bed. No two may touch.' },
  { slug: 'hive-mind', name: 'Hive Mind', kind: 'Strategy', text: 'Find the hidden nectar before a rival hive that learns as it flies.' },
  { slug: 'stack-tower', name: 'Stack Tower', kind: 'Timing', text: 'A bee brings the boxes, you drop them. Miss a little and the tower gets thinner.' },
  { slug: 'memory-flip', name: 'Memory Flip', kind: 'Memory', text: 'Eight pairs, face down. Clear them fast and with few misses.' },
];

const list = document.getElementById('games');
list.innerHTML = GAMES.map((game) => `
  <li>
    <a class="game-card" href="./${game.slug}/" data-game="${game.slug}">
      <canvas aria-hidden="true"></canvas>
      <div class="game-card-body">
        <h3>${game.name}</h3>
        <p>${game.text}</p>
        <p class="game-card-meta"><span>${game.kind}</span><span data-best></span></p>
      </div>
    </a>
  </li>`).join('');

async function showBest(card) {
  const { entries } = await getLeaderboard(card.dataset.game, 'all', 1);
  if (!entries.length) return;
  const [best] = entries;
  card.querySelector('[data-best]').innerHTML =
    `Best <strong>${best.score.toLocaleString('en')}</strong> by ${escapeHtml(best.username)}`;
}

// Art is decoration: if a sheet fails to load, the page still works
mountGarden(document.getElementById('garden')).catch(() => {});
const cards = [...list.querySelectorAll('.game-card')];
for (const card of cards) mountPreview(card, card.dataset.game).catch(() => {});

for (const link of document.querySelectorAll('[data-dashboard]')) link.href = DASHBOARD_URL;

const accountLink = document.getElementById('account-link');
const showPlayer = () => { accountLink.textContent = auth.player()?.username ?? 'Log in'; };
auth.onChange(showPlayer);
showPlayer();

mountAccount(document.getElementById('account'));
mountServerStatus(document.getElementById('server-status')).then((up) => {
  if (up) cards.forEach((card) => showBest(card).catch(() => {}));
});
