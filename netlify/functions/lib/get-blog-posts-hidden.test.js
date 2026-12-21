import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listBlogPosts } from '../get-blog-posts.js';
import { BLOG_POSTS_HEADER } from './sheets.js';

const row = (id, publishedAt, slug) => {
  const post = { id, publishedAt, url: `https://www.quitefrankly.tv/quite-frankly-originals/${slug}` };
  return BLOG_POSTS_HEADER.map((field) => post[field] ?? '');
};
const getRowsFn = async () => [
  BLOG_POSTS_HEADER,
  row('a', '2026-11-17T00:00:00.000Z', 'world-war-truth'),
  row('b', '2026-11-14T00:00:00.000Z', 'a-dawning-light'),
  row('c', '2026-10-28T00:00:00.000Z', 'when-lightning-strikes'),
  row('d', '2026-05-02T00:00:00.000Z', 'brains-buns'),
];

test('posts that belong to the Substack tab are left out of the Blog list', async () => {
  const { posts } = await listBlogPosts({ getRowsFn });
  assert.deepEqual(posts.map((p) => p.id), ['c', 'd']);
});

test('hidden posts do not use up page slots', async () => {
  const page = await listBlogPosts({ getRowsFn, limit: 1 });
  assert.deepEqual(page.posts.map((p) => p.id), ['c']);
  assert.equal(page.hasMore, true);
});
