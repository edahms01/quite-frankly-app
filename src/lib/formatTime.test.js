import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatTime } from '../utils/formatTime.js';

test('under an hour reads as minutes and seconds', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(65), '1:05');
  assert.equal(formatTime(3599), '59:59');
});

test('an hour or more reads as hours, minutes and seconds', () => {
  assert.equal(formatTime(3600), '1:00:00');
  assert.equal(formatTime(6769), '1:52:49');
});

test('unknown times read as zero', () => {
  assert.equal(formatTime(NaN), '0:00');
  assert.equal(formatTime(-1), '0:00');
});

// The iOS player is a sheet that already starts below the status bar; Android's covers the whole screen.
test('full player keeps the close arrow below the Android status bar', () => {
  const screen = readFileSync(new URL('../screens/modal/FullPlayer.js', import.meta.url), 'utf8');
  assert.match(screen, /Platform\.OS === 'android' \? insets\.top : 0/);
});
