import { test } from 'node:test';
import assert from 'node:assert/strict';
import { broadcastsToRecheck, refreshBroadcasts, syncLiveState, isOnAir } from './broadcasts.js';

const NOW = Date.parse('2026-12-23T00:30:00Z');

function video(id, liveBroadcastContent, details, duration = 'P0D') {
  return { id, snippet: { liveBroadcastContent }, contentDetails: { duration }, liveStreamingDetails: details };
}

function api(videos) {
  return async () => ({ ok: true, json: async () => ({ items: videos }) });
}

test('rechecks upcoming, on-air and last week\'s streams, not old ones or plain uploads', () => {
  const archive = [
    { id: 'up', contentType: 'upcoming' },
    { id: 'recent', contentType: 'live', publishedAt: '2026-12-20T00:00:00Z' },
    { id: 'old', contentType: 'live', publishedAt: '2026-11-01T00:00:00Z' },
    { id: 'stuck', contentType: 'live', liveNow: true, publishedAt: '2026-11-01T00:00:00Z' },
    { id: 'clip', contentType: 'video', publishedAt: '2026-12-22T00:00:00Z' },
  ];
  assert.deepEqual(broadcastsToRecheck(archive, NOW).map((e) => e.id), ['up', 'stuck', 'recent']);
});

test('a placeholder that goes on air is marked live now and dated to when it started', async () => {
  const archive = [{ id: 'show', contentType: 'upcoming', publishedAt: '2026-12-22T15:00:00Z', scheduledStartTime: '2026-12-23T00:00:00Z' }];
  const fetchFn = api([video('show', 'live', { scheduledStartTime: '2026-12-23T00:00:00Z', actualStartTime: '2026-12-23T00:01:00Z' })]);
  const { archive: next, changed } = await refreshBroadcasts({ archive, apiKey: 'k', fetchFn, now: NOW });
  assert.equal(changed, true);
  assert.equal(next[0].contentType, 'live');
  assert.equal(next[0].liveNow, true);
  assert.equal(next[0].publishedAt, '2026-12-23T00:01:00Z');
});

test('a finished stream is marked ended and gets its real duration', async () => {
  const archive = [{ id: 'show', contentType: 'live', liveNow: true, durationSeconds: 0, publishedAt: '2026-12-23T00:00:00Z' }];
  const fetchFn = api([video('show', 'none', { actualEndTime: '2026-12-23T02:00:00Z' }, 'PT2H')]);
  const { archive: next } = await refreshBroadcasts({ archive, apiKey: 'k', fetchFn, now: NOW });
  assert.equal(next[0].liveNow, false);
  assert.equal(next[0].ended, true);
  assert.equal(next[0].durationSeconds, 7200);
});

test('a rescheduled placeholder follows the new start time', async () => {
  const archive = [{ id: 'show', contentType: 'upcoming', scheduledStartTime: '2026-12-23T00:00:00Z' }];
  const fetchFn = api([video('show', 'upcoming', { scheduledStartTime: '2026-12-24T00:00:00Z' })]);
  const { archive: next } = await refreshBroadcasts({ archive, apiKey: 'k', fetchFn, now: NOW });
  assert.equal(next[0].scheduledStartTime, '2026-12-24T00:00:00Z');
  assert.equal(next[0].contentType, 'upcoming');
});

test('a premiere of a finished video is not treated as Frank being on air', async () => {
  const archive = [{ id: 'prem', contentType: 'upcoming' }];
  const fetchFn = api([video('prem', 'live', {}, 'PT10M')]);
  const { archive: next } = await refreshBroadcasts({ archive, apiKey: 'k', fetchFn, now: NOW });
  assert.equal(next[0].liveNow, false);
});

test('a video YouTube no longer returns is hidden, and comes back if it reappears', async () => {
  const archive = [{ id: 'gone', contentType: 'live', publishedAt: '2026-12-22T00:00:00Z' }];
  const hidden = await refreshBroadcasts({ archive, apiKey: 'k', fetchFn: api([]), now: NOW });
  assert.equal(hidden.archive[0].unavailable, true);
  const back = await refreshBroadcasts({ archive: hidden.archive, apiKey: 'k', fetchFn: api([video('gone', 'none', {}, 'PT1H')]), now: NOW });
  assert.equal(back.archive[0].unavailable, false);
});

test('a failed YouTube call or missing key changes nothing', async () => {
  const archive = [{ id: 'show', contentType: 'live', publishedAt: '2026-12-22T00:00:00Z' }];
  for (const args of [
    { apiKey: 'k', fetchFn: async () => ({ ok: false, status: 403 }) },
    { apiKey: 'k', fetchFn: async () => { throw new Error('network'); } },
    { apiKey: undefined, fetchFn: api([]) },
  ]) {
    const result = await refreshBroadcasts({ archive, now: NOW, ...args });
    assert.equal(result.changed, false);
    assert.deepEqual(result.archive, archive);
  }
});

test('on air when either Twitch or a recent YouTube check says so', () => {
  const fresh = { videoId: 'v', checkedAt: new Date(NOW - 60000).toISOString() };
  const stale = { videoId: 'v', checkedAt: new Date(NOW - 3600000).toISOString() };
  assert.equal(isOnAir({ twitch: { isLive: true }, youtube: null, now: NOW }), true);
  assert.equal(isOnAir({ twitch: { isLive: false }, youtube: fresh, now: NOW }), true);
  assert.equal(isOnAir({ twitch: { isLive: false }, youtube: stale, now: NOW }), false);
  assert.equal(isOnAir({ twitch: null, youtube: null, now: NOW }), false);
});

test('syncLiveState writes the YouTube flag and the card together', async () => {
  const writes = {};
  const archive = [
    { id: 'clip', contentType: 'video', publishedAt: '2026-12-23T00:10:00Z' },
    { id: 'show', contentType: 'live', liveNow: true, publishedAt: '2026-12-23T00:00:00Z' },
  ];
  await syncLiveState({ items: archive, archive, twitchLive: false, now: NOW, setJSONFn: async (s, k, v) => { writes[`${s}/${k}`] = v; } });
  assert.equal(writes['qf-live-status/youtube'].videoId, 'show');
  assert.equal(writes['qf-youtube-cache/feed'].mostRecent.id, 'show');
  assert.equal(writes['qf-youtube-cache/feed'].mostRecent.isLive, true);
});
