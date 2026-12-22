// Layout rules for the floating game window. The screens import native modules, so this reads their source.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8');
const sources = readdirSync(join(root, 'src'), { recursive: true })
  .filter((f) => f.endsWith('.js') && !f.endsWith('.test.js'))
  .map((f) => join('src', f))
  .concat('App.js');

test('no source uses StyleSheet.absoluteFillObject, which React Native removed (it is silently undefined)', () => {
  assert.deepEqual(sources.filter((f) => read(f).includes('absoluteFillObject')), []);
});

test('Play: the game window moves over the whole screen, below the status bar', () => {
  const games = read('src/screens/games/Games.js');
  assert.match(games, /<View style=\{styles\.container\} onLayout=/);
  assert.match(games, /avoidRect=\{null\}/);
  assert.match(games, /top: insets\.top/);
});

// YouTube API "Required Minimum Functionality": nothing may be displayed in front of any part of the player.
test('video screen: the game window is still kept below the YouTube player', () => {
  assert.match(read('src/screens/watch/VideoPlayer.js'), /avoidRect=\{\{ top: 0, left: 0, width: windowWidth, height: PLAYER_HEIGHT \}\}/);
});
