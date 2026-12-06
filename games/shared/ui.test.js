import assert from 'node:assert/strict';
import { it } from 'node:test';
import { describeResult, escapeHtml } from './ui.js';

it('escapes HTML special characters', () => {
  assert.equal(escapeHtml('<img src=x onerror="a()">&\''), '&lt;img src=x onerror=&quot;a()&quot;&gt;&amp;&#39;');
});

it('describes every score result', () => {
  assert.equal(describeResult({ saved: true, personalBest: true }), 'New personal best!');
  assert.equal(describeResult({ saved: true, personalBest: false }), 'Score saved.');
  assert.equal(describeResult({ saved: false, reason: 'not-logged-in' }), 'Log in to save your score.');
  assert.equal(describeResult({ saved: false, reason: 'offline' }), 'Server unreachable, score not saved.');
  assert.equal(describeResult({ saved: false, reason: 'rejected', message: 'Too fast' }), 'Score not saved: Too fast');
});
