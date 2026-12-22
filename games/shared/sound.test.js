import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SOUNDS as DODGE_RUNNER } from '../dodge-runner/logic.js';
import { SOUNDS as HIVE_MIND } from '../hive-mind/logic.js';
import { SOUNDS as MEMORY_FLIP } from '../memory-flip/logic.js';
import { SOUNDS as QUEEN_BEES } from '../queen-bees/logic.js';
import { SOUNDS as STACK_TOWER, dropSound } from '../stack-tower/logic.js';
import { SOUND_LIBRARY, comboFrequencies } from './sound.js';

describe('game sounds', () => {
  it('every sound a game uses is defined in the synth library', () => {
    for (const name of [...MEMORY_FLIP, ...STACK_TOWER, ...HIVE_MIND, ...QUEEN_BEES, ...DODGE_RUNNER]) {
      assert.equal(typeof SOUND_LIBRARY[name], 'function', `missing sound ${name}`);
    }
  });

  it('Stack Tower drops map to declared sounds', () => {
    assert.equal(dropSound(false, 0), 'place');
    assert.equal(dropSound(true, 1), 'combo-1');
    assert.equal(dropSound(true, 9), 'combo-4');
    for (const name of [dropSound(false, 0), dropSound(true, 1), dropSound(true, 9)]) {
      assert.ok(STACK_TOWER.includes(name), `${name} is declared`);
    }
  });
});

describe('comboFrequencies', () => {
  it('plays a rising major triad', () => {
    const [root, third, fifth] = comboFrequencies(1);
    assert.ok(Math.abs(root - 523.25) < 0.01, 'starts on C5');
    assert.ok(root < third && third < fifth);
    assert.ok(Math.abs(fifth / root - 2 ** (7 / 12)) < 1e-9, 'perfect fifth');
  });

  it('rises with each combo level and caps at 4', () => {
    const roots = [1, 2, 3, 4].map((level) => comboFrequencies(level)[0]);
    for (let i = 1; i < roots.length; i++) assert.ok(roots[i] > roots[i - 1]);
    assert.deepEqual(comboFrequencies(9), comboFrequencies(4));
    assert.deepEqual(comboFrequencies(0), comboFrequencies(1));
  });
});
