// Which archive posts should be in the app by now but are not.
const GRACE_MS = 3 * 60 * 60 * 1000; // hourly poll, plus slack

export function findMissingPosts(archive, appPosts, { now, graceMs = GRACE_MS }) {
  if (!Array.isArray(archive) || archive.length === 0) throw new Error('Substack archive is empty or unreadable');
  const have = new Set(appPosts.map((p) => String(p.id)));
  return archive.filter((p) => now - Date.parse(p.post_date) > graceMs && !have.has(String(p.id)));
}
