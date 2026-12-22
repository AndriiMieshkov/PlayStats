import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { ICONS } from '../memory-flip/logic.js';
import { indexFrames } from './assets.js';

const ASSETS = new URL('../assets/', import.meta.url);

/** Width and height from a PNG's IHDR chunk. */
function pngSize(url) {
  const bytes = readFileSync(url);
  assert.equal(bytes.toString('ascii', 1, 4), 'PNG', 'not a PNG');
  return { w: bytes.readUInt32BE(16), h: bytes.readUInt32BE(20) };
}

function loadSheet(name) {
  const data = JSON.parse(readFileSync(new URL(`${name}.json`, ASSETS), 'utf8'));
  return { data, frames: indexFrames(data), png: pngSize(new URL(`${name}.png`, ASSETS)) };
}

describe('memory-flip sprite sheet', () => {
  const { data, frames, png } = loadSheet('memory-flip');

  it('matches its PNG and keeps every frame inside it', () => {
    assert.deepEqual(png, { w: data.meta.size.w, h: data.meta.size.h });
    for (const [name, f] of frames) {
      assert.ok(f.x >= 0 && f.y >= 0 && f.x + f.w <= png.w && f.y + f.h <= png.h, `${name} outside the sheet`);
    }
  });

  it('has a 16×16 icon for every card in the game', () => {
    for (const icon of ICONS) {
      const f = frames.get(`memory-icons/${icon}-0`);
      assert.ok(f, `missing icon ${icon}`);
      assert.deepEqual([f.w, f.h], [16, 16], icon);
    }
  });

  it('has the 30×38 card faces and back', () => {
    for (const card of ['face', 'matched', 'back']) {
      const f = frames.get(`memory-cards/${card}-0`);
      assert.ok(f, `missing card ${card}`);
      assert.deepEqual([f.w, f.h], [30, 38], card);
    }
  });

  it('has a 4-frame sparkle animation', () => {
    for (let i = 0; i < 4; i++) assert.ok(frames.has(`sparkle/sparkle-${i}`), `sparkle frame ${i}`);
  });
});

describe('hive-mind sprite sheet', () => {
  const { data, frames, png } = loadSheet('hive-mind');

  it('matches its PNG', () => {
    assert.deepEqual(png, { w: data.meta.size.w, h: data.meta.size.h });
  });

  it('has every frame the game draws', () => {
    const expected = {
      'hive-bees/bee-0': [12, 10], 'hive-bees/bee-1': [12, 10], 'hive-bees/rival-0': [12, 10], 'hive-bees/rival-1': [12, 10],
      'hive-hives/player-0': [22, 20], 'hive-hives/rival-0': [22, 20],
      'hive-flowers/daisy-0': [7, 9], 'hive-flowers/tulip-0': [7, 9], 'hive-flowers/bluebell-0': [7, 9],
      'hive-flowers/drop-0': [7, 9], 'hive-grass/grass-0': [16, 16],
    };
    for (const [name, size] of Object.entries(expected)) {
      const f = frames.get(name);
      assert.ok(f, `missing ${name}`);
      assert.deepEqual([f.w, f.h], size, name);
    }
  });
});

describe('queen-bees sprite sheet', () => {
  const { data, frames, png } = loadSheet('queen-bees');

  it('matches its PNG and has the queen and clash frames', () => {
    assert.deepEqual(png, { w: data.meta.size.w, h: data.meta.size.h });
    for (const name of ['queen-bees/queen-0', 'queen-bees/clash-0']) {
      const f = frames.get(name);
      assert.ok(f, `missing ${name}`);
      assert.deepEqual([f.w, f.h], [15, 12], name);
    }
  });
});

describe('garden sprite sheet', () => {
  const { data, frames, png } = loadSheet('garden');

  it('matches its PNG and has every frame the home page draws', () => {
    assert.deepEqual(png, { w: data.meta.size.w, h: data.meta.size.h });
    const expected = {
      'garden-sky/sky-0': [16, 180],
      'garden-layers/hills-0': [256, 72], 'garden-layers/trees-0': [256, 72], 'garden-layers/bed-0': [256, 72],
      'garden-props/moon-0': [48, 48], 'garden-props/cloud1-0': [48, 48], 'garden-props/cloud2-0': [48, 48], 'garden-props/hive-0': [48, 48],
      'garden-bee/bee-0': [24, 20], 'garden-bee/bee-1': [24, 20], 'garden-bee/bee-2': [24, 20], 'garden-bee/bee-3': [24, 20],
    };
    for (const [name, size] of Object.entries(expected)) {
      const f = frames.get(name);
      assert.ok(f, `missing ${name}`);
      assert.deepEqual([f.w, f.h], size, name);
    }
  });
});

describe('stack-tower sprite sheet', () => {
  const { data, frames, png } = loadSheet('stack-tower');

  it('matches its PNG and has every frame the game draws', () => {
    assert.deepEqual(png, { w: data.meta.size.w, h: data.meta.size.h });
    const boxes = ['cyan', 'green', 'yellow', 'orange', 'red', 'purple', 'blue', 'sawn-left', 'sawn-right'];
    const expected = [...boxes.map((name) => [`stack-boxes/${name}`, 24, 12]), ['stack-stand/bench', 88, 12],
      ...['dusk', 'night', 'stars'].map((name) => [`stack-sky/${name}`, 16, 256])];
    for (const [name, w, h] of expected) {
      const f = frames.get(`${name}-0`);
      assert.ok(f, `missing ${name}-0`);
      assert.deepEqual([f.w, f.h], [w, h], name);
    }
  });
});

describe('dodge-runner sprite sheet', () => {
  const { data, frames, png } = loadSheet('dodge-runner');

  it('matches its PNG and has every frame the game draws', () => {
    assert.deepEqual(png, { w: data.meta.size.w, h: data.meta.size.h });
    const expected = {
      'runner-beetle/run': [4, 28, 24], 'runner-beetle/jump': [2, 28, 24], 'runner-beetle/slide': [2, 28, 24], 'runner-beetle/crash': [1, 28, 24],
      'runner-things/mushroom': [1, 32, 24], 'runner-things/pot': [1, 32, 24], 'runner-things/bramble': [1, 32, 24],
      'runner-flyers/spider': [2, 24, 20], 'runner-flyers/wasp': [2, 24, 20], 'runner-pollen/pollen': [4, 11, 11],
      'runner-sky/dusk': [1, 16, 190], 'runner-sky/night': [1, 16, 190], 'runner-sky/dawn': [1, 16, 190], 'runner-ground/path': [1, 64, 28],
    };
    for (const [name, [count, w, h]] of Object.entries(expected)) {
      for (let i = 0; i < count; i++) {
        const f = frames.get(`${name}-${i}`);
        assert.ok(f, `missing ${name}-${i}`);
        assert.deepEqual([f.w, f.h], [w, h], name);
      }
    }
  });
});

describe('favicon', () => {
  it('exists at tab and home-screen sizes', () => {
    assert.deepEqual(pngSize(new URL('../favicon.png', import.meta.url)), { w: 32, h: 32 });
    assert.deepEqual(pngSize(new URL('../apple-touch-icon.png', import.meta.url)), { w: 192, h: 192 });
  });
});

