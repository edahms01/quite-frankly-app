// Every archive post published on or after `since`, paging back as needed.
export async function collectArchiveSince(fetchPage, since, { maxPages = 20 } = {}) {
  const sinceMs = Date.parse(since);
  if (!Number.isFinite(sinceMs)) throw new Error(`since is not a date: "${since}"`);
  const posts = [];
  let cursor = null;
  for (let page = 0; page < maxPages; page++) {
    const { posts: batch, nextCursor } = await fetchPage(cursor);
    posts.push(...batch);
    const reached = batch.some((p) => Date.parse(p.post_date) < sinceMs);
    if (reached || !nextCursor || batch.length === 0) return posts.filter((p) => Date.parse(p.post_date) >= sinceMs);
    cursor = nextCursor;
  }
  throw new Error(`Hit the page cap (${maxPages}) before reaching ${since}`);
}
