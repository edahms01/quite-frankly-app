import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Screens import native modules, so the header wiring is checked by reading their source.
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Home and every other header show the countdown beside ON AIR', () => {
  const status = read('../components/HeaderStatus.js');
  assert.match(status, /useYouTubeFeed\(\)/);
  assert.match(status, /<UpcomingCountdown scheduledStartTime=\{mostRecent\?\.scheduledStartTime\} \/>\s*<OnAirBadge \/>/);
  for (const path of ['../screens/home/Home.js', '../components/BackHeader.js']) {
    assert.match(read(path), /<HeaderStatus \/>/);
  }
});

test('the header row is centered vertically, and the wordmark gives way instead of overlapping', () => {
  const home = read('../screens/home/Home.js');
  assert.doesNotMatch(home, /alignItems: 'flex-end'|avatarNudge/);
  assert.match(home, /<Wordmark width=\{190\} style=\{styles\.wordmark\} \/>/);
  assert.match(home, /wordmark: \{\s*flexShrink: 1,/);
  assert.match(read('../screens/watch/VideoPlayer.js'), /<Wordmark width=\{190\} style=\{\{ maxWidth: '100%' \}\} \/>/);
});
