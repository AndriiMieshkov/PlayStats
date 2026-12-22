import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { it } from 'node:test';

const root = new URL('../', import.meta.url);
const games = readdirSync(root).filter((name) => existsSync(new URL(`${name}/game.js`, root)));

it('every page has a description and a link preview whose picture exists', () => {
  assert.equal(games.length, 5);
  for (const page of ['', ...games.map((game) => `${game}/`)]) {
    const html = readFileSync(new URL(`${page}index.html`, root), 'utf8');
    const meta = (key) => html.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]+)"`))?.[1];
    for (const key of ['description', 'og:title', 'og:description', 'og:image:alt']) assert.ok(meta(key), `${page}: ${key}`);
    const site = meta('og:url').slice(0, page ? -page.length : undefined);
    assert.equal(meta('og:url'), site + page);
    assert.ok(meta('og:image').startsWith(site), `${page}: og:image must be absolute`);
    assert.ok(existsSync(new URL(meta('og:image').slice(site.length), root)), `${page}: og:image is missing`);
  }
});
