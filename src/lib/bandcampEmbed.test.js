import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bandcampNavigation, BANDCAMP_ALBUM_URL, bandcampEmbedHeight, BANDCAMP_EMBED_URL } from './bandcampEmbed.js';

test('embed is the large player (art, buy and share footer) without the track list', () => {
  assert.match(BANDCAMP_EMBED_URL, /\/size=large\//);
  assert.match(BANDCAMP_EMBED_URL, /\/tracklist=false\//);
});

test('the card is as tall as the square art plus the whole panel under it, so nothing is cut off', () => {
  assert.equal(bandcampEmbedHeight(370), 490);
  assert.equal(bandcampEmbedHeight(379.4), 499);
  assert.match(readFileSync(new URL('../screens/home/Music.js', import.meta.url), 'utf8'), /height: bandcampEmbedHeight\(windowWidth - 2 \* spacing\.md\)/);
});

test('the player loads in the card; buy, share and album links open in the browser; anything else is refused', () => {
  assert.equal(bandcampNavigation(BANDCAMP_EMBED_URL), 'stay');
  assert.equal(bandcampNavigation('about:blank'), 'stay');
  assert.equal(bandcampNavigation(BANDCAMP_ALBUM_URL), 'browser');
  assert.equal(bandcampNavigation('https://bandcamp.com/cart'), 'browser');
  for (const u of ['https://evilbandcamp.com/x', 'https://bandcamp.com.evil.com/', 'http://bandcamp.com/', 'https://paypal.com/x', 'javascript:alert(1)', undefined, null, 42]) {
    assert.equal(bandcampNavigation(u), 'block', String(u));
  }
});

test('Jam wires the guard onto the Bandcamp WebView and offers Open in Bandcamp', () => {
  const src = readFileSync(new URL('../screens/home/Music.js', import.meta.url), 'utf8');
  assert.match(src, /source=\{\{ uri: BANDCAMP_EMBED_URL \}\}[\s\S]*onShouldStartLoadWithRequest=\{onBandcampRequest\}/);
  assert.match(src, /WebBrowser\.openBrowserAsync\(request\.url/);
  assert.match(src, /setSupportMultipleWindows=\{false\}/);
  assert.match(src, /Linking\.openURL\(BANDCAMP_ALBUM_URL\)[\s\S]*Open in Bandcamp/);
});
