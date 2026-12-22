import test from 'node:test';
import assert from 'node:assert/strict';
import { countdownTime } from '../utils/countdownTime.js';

const NOW = Date.parse('2026-12-22T23:00:00Z');
const inMinutes = (minutes) => new Date(NOW + minutes * 60000).toISOString();

test('under an hour away reads as minutes only', () => {
  assert.equal(countdownTime(inMinutes(30), NOW), '30 min');
  assert.equal(countdownTime(inMinutes(19.5), NOW), '20 min');
  assert.equal(countdownTime(inMinutes(1), NOW), '1 min');
});

test('an hour or more keeps the hours (Watch can list a stream scheduled well ahead)', () => {
  assert.equal(countdownTime(inMinutes(60), NOW), '1h 0m');
  assert.equal(countdownTime(inMinutes(125), NOW), '2h 5m');
});

test('nothing to count down to', () => {
  assert.equal(countdownTime(inMinutes(0), NOW), null);
  assert.equal(countdownTime(inMinutes(-5), NOW), null);
  assert.equal(countdownTime(null, NOW), null);
  assert.equal(countdownTime('not a date', NOW), null);
});
