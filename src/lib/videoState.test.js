import test from 'node:test';
import assert from 'node:assert/strict';
import { pillType, videoState, videoStatusLabel } from './videoState.js';

const NOW = Date.parse('2026-12-22T23:40:00Z');
const at = (iso) => ({ contentType: 'upcoming', scheduledStartTime: iso });

test('live wins over every other state, from the feed or the archive', () => {
  assert.equal(videoState({ contentType: 'upcoming', isLive: true }, NOW), 'live');
  assert.equal(videoState({ contentType: 'live', liveNow: true }, NOW), 'live');
  assert.equal(pillType({ contentType: 'live', liveNow: true }, NOW), 'onair');
  assert.equal(videoStatusLabel({ contentType: 'live', liveNow: true }, NOW), 'Live now');
});

test('a scheduled stream reads as upcoming with its countdown', () => {
  const video = at('2026-12-23T00:00:00Z');
  assert.equal(videoState(video, NOW), 'upcoming');
  assert.equal(pillType(video, NOW), 'upcoming');
  assert.equal(videoStatusLabel(video, NOW), 'Starts in 0h 20m');
});

test('a start time just passed reads "Starting soon"; a placeholder that never aired drops the label', () => {
  assert.equal(videoStatusLabel(at('2026-12-22T23:30:00Z'), NOW), 'Starting soon');
  const stale = at('2026-12-22T20:00:00Z');
  assert.equal(videoState(stale, NOW), null);
  assert.equal(videoStatusLabel(stale, NOW), null);
  assert.equal(pillType(stale, NOW), undefined);
});

test('ordinary videos and finished streams keep their own pill and no status label', () => {
  assert.equal(videoState({ contentType: 'live', ended: true }, NOW), null);
  assert.equal(pillType({ contentType: 'short' }, NOW), 'short');
  assert.equal(videoStatusLabel({ contentType: 'video' }, NOW), null);
  assert.equal(videoState(null, NOW), null);
});
