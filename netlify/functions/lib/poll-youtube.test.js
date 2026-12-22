import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runPollYouTube, config } from '../poll-youtube.js';

const NOW = Date.parse('2026-12-23T00:30:00Z');

function rss(entries) {
  const body = entries
    .map((e) => `<entry><yt:videoId>${e.id}</yt:videoId><title>${e.id}</title><published>${e.publishedAt}</published></entry>`)
    .join('');
  return `<feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015">${body}</feed>`;
}

function harness({ entries = [], archive = [], videos = [], rssOk = true, apiOk = true, sheetIds = [] } = {}) {
  const blobs = { 'qf-youtube-archive/episodes': archive };
  const rows = [];
  let sheetReads = 0;
  const deps = {
    now: () => NOW,
    apiKey: 'k',
    fetchFn: async (url) => {
      if (url.includes('feeds/videos.xml')) return { ok: rssOk, status: rssOk ? 200 : 500, text: async () => rss(entries) };
      return { ok: apiOk, status: apiOk ? 200 : 500, json: async () => ({ items: videos }) };
    },
    getJSONFn: async (s, k, fallback) => blobs[`${s}/${k}`] ?? fallback,
    setJSONFn: async (s, k, v) => { blobs[`${s}/${k}`] = v; },
    getColumnFn: async () => { sheetReads += 1; return sheetIds; },
    appendRowFn: async (tab, row) => { rows.push(row); },
    notifyFn: async () => {},
  };
  return { deps, blobs, rows, sheetReads: () => sheetReads };
}

const live = {
  id: 'show',
  snippet: { liveBroadcastContent: 'live', description: '' },
  contentDetails: { duration: 'P0D' },
  liveStreamingDetails: { scheduledStartTime: '2026-12-23T00:00:00Z', actualStartTime: '2026-12-23T00:00:00Z' },
};

test('runs every 5 minutes', () => {
  assert.equal(config.schedule, '*/5 * * * *');
});

test('a stream that is new and already on air takes the card as live', async () => {
  const h = harness({ entries: [{ id: 'show', publishedAt: '2026-12-23T00:00:00Z' }], videos: [live] });
  await runPollYouTube(h.deps);
  assert.equal(h.rows.length, 1);
  assert.equal(h.blobs['qf-youtube-cache/feed'].mostRecent.id, 'show');
  assert.equal(h.blobs['qf-youtube-cache/feed'].mostRecent.isLive, true);
  assert.equal(h.blobs['qf-live-status/youtube'].videoId, 'show');
});

test('a video whose YouTube lookup fails is left for the next run, not filed as a plain video', async () => {
  const h = harness({ entries: [{ id: 'show', publishedAt: '2026-12-23T00:00:00Z' }], apiOk: false });
  await runPollYouTube(h.deps);
  assert.equal(h.rows.length, 0);
  assert.deepEqual(h.blobs['qf-youtube-archive/episodes'], []);
});

test('known streams are still checked when the RSS feed is down', async () => {
  const h = harness({ rssOk: false, archive: [{ id: 'show', contentType: 'upcoming', scheduledStartTime: '2026-12-23T00:00:00Z' }], videos: [live] });
  await runPollYouTube(h.deps);
  assert.equal(h.blobs['qf-youtube-cache/feed'].mostRecent.isLive, true);
});

test('the sheet is not read when the feed has nothing new', async () => {
  const h = harness({ entries: [{ id: 'clip', publishedAt: '2026-12-22T00:00:00Z' }], archive: [{ id: 'clip', contentType: 'video', publishedAt: '2026-12-22T00:00:00Z' }] });
  await runPollYouTube(h.deps);
  assert.equal(h.sheetReads(), 0);
});
