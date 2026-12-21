import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectArchiveSince } from './substackBackfill.mjs';

const post = (id, date) => ({ id, post_date: `${date}T00:00:00.000Z` });
const pages = {
  first: { posts: [post(4, '2026-12-04'), post(3, '2026-12-03')], nextCursor: 'c2' },
  c2: { posts: [post(2, '2026-11-02'), post(1, '2026-10-01')], nextCursor: 'c3' },
};
const fetchPage = async (cursor) => pages[cursor ?? 'first'];

test('pages back to the since date and drops anything older', async () => {
  const posts = await collectArchiveSince(fetchPage, '2026-10-31');
  assert.deepEqual(posts.map((p) => p.id), [4, 3, 2]);
});

test('stops when there is no next page', async () => {
  const one = async () => ({ posts: [post(9, '2026-12-01')], nextCursor: null });
  assert.equal((await collectArchiveSince(one, '2026-01-01')).length, 1);
});

test('throws rather than return a partial list when the page cap is hit', async () => {
  await assert.rejects(collectArchiveSince(fetchPage, '2026-01-01', { maxPages: 1 }), /page cap/);
});

test('rejects a since value that is not a date', async () => {
  await assert.rejects(collectArchiveSince(fetchPage, 'soon'), /since/);
});
