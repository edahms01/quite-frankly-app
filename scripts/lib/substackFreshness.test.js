import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findMissingPosts } from './substackFreshness.mjs';

const now = Date.parse('2026-12-21T12:00:00.000Z');
const archive = [
  { id: 3, title: 'just posted', post_date: '2026-12-21T11:00:00.000Z' },
  { id: 2, title: 'missing', post_date: '2026-12-20T00:00:00.000Z' },
  { id: 1, title: 'present', post_date: '2026-12-19T00:00:00.000Z' },
];

test('reports posts older than the grace period that the app lacks', () => {
  assert.deepEqual(findMissingPosts(archive, [{ id: '1' }], { now }).map((p) => p.id), [2]);
});

test('nothing missing when the app has every settled post', () => {
  assert.deepEqual(findMissingPosts(archive, [{ id: '1' }, { id: '2' }], { now }), []);
});

test('an empty archive is an error, not a pass', () => {
  assert.throws(() => findMissingPosts([], [], { now }), /archive/);
});
