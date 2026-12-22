import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MAX_SAVED_POSITIONS, isAtEnd, nextSpeed, parsePositions, parseSpeed, rememberPosition, skipTarget } from './podcastPlayback.js';

test('speed cycles 1x, 1.25x, 1.5x, 2x and back to 1x', () => {
  assert.deepEqual([1, 1.25, 1.5, 2].map(nextSpeed), [1.25, 1.5, 2, 1]);
  assert.equal(nextSpeed(7), 1);
});

test('a stored speed is used only if it is one of the offered speeds', () => {
  assert.equal(parseSpeed('1.5'), 1.5);
  assert.equal(parseSpeed('9'), 1);
  assert.equal(parseSpeed(null), 1);
});

test('skipping stays inside the episode', () => {
  assert.equal(skipTarget(100, 600, 30), 130);
  assert.equal(skipTarget(100, 600, -30), 70);
  assert.equal(skipTarget(10, 600, -30), 0);
  assert.equal(skipTarget(590, 600, 30), 600);
  assert.equal(skipTarget(100, 0, 30), 130); // length not known yet
});

test('a position in the middle of an episode is remembered', () => {
  assert.deepEqual(rememberPosition({}, 'a', 754.6, 7000), { a: 754 });
});

test('the first seconds of a replay do not erase the remembered position', () => {
  const saved = { a: 754 };
  assert.equal(rememberPosition(saved, 'a', 0, 7000), saved);
});

test('a finished (or nearly finished) episode is forgotten, so it starts over next time', () => {
  assert.deepEqual(rememberPosition({ a: 754 }, 'a', 6980, 7000), {});
  assert.deepEqual(rememberPosition({ a: 754 }, 'a', 7000, 7000), {});
});

test('only the most recently played episodes are kept', () => {
  let saved = {};
  for (let i = 0; i <= MAX_SAVED_POSITIONS; i += 1) saved = rememberPosition(saved, `ep:${i}`, 100, 7000);
  assert.equal(Object.keys(saved).length, MAX_SAVED_POSITIONS);
  assert.equal(saved['ep:0'], undefined);
  assert.equal(saved[`ep:${MAX_SAVED_POSITIONS}`], 100);
});

test('unreadable stored positions are ignored', () => {
  assert.deepEqual(parsePositions('not json'), {});
  assert.deepEqual(parsePositions(null), {});
  assert.deepEqual(parsePositions('[1]'), {});
  assert.deepEqual(parsePositions('{"a":12,"b":"x"}'), { a: 12 });
});

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('an episode that has played to the end is recognised, so play can start it over', () => {
  assert.equal(isAtEnd(7000, 7000), true);
  assert.equal(isAtEnd(6999.6, 7000), true);
  assert.equal(isAtEnd(6990, 7000), false);
  assert.equal(isAtEnd(0, 0), false); // length not known yet
});

test('play rewinds a finished episode', () => {
  assert.match(read('../context/AudioPlayerContext.js'), /if \(isAtEnd\(player\.currentTime, player\.duration\)\) player\.seekTo\(0\);/);
});

// The player and screens import native modules, so the wiring is checked by reading their source.

test('lock screen shows skip buttons, and the player offers skip and speed', () => {
  const context = read('../context/AudioPlayerContext.js');
  assert.match(context, /showSeekForward: true, showSeekBackward: true/);
  assert.match(context, /player\.setPlaybackRate\(/);
  const screen = read('../screens/modal/FullPlayer.js');
  assert.match(screen, /skipBy\(-SKIP_SECONDS\)/);
  assert.match(screen, /skipBy\(SKIP_SECONDS\)/);
  assert.match(screen, /onPress=\{cycleSpeed\}/);
});
