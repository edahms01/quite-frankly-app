// Fails when the app's Substack list is missing recent posts, so a broken
// poller gets noticed. Run daily by .github/workflows/substack-freshness.yml.
// No dependencies, so the workflow needs no install step.
import { findMissingPosts } from './lib/substackFreshness.mjs';

const ARCHIVE_URL = 'https://quitefranklyofficial.substack.com/api/v1/archive?sort=new&limit=5';
const APP_URL = 'https://quite-frankly-app.netlify.app/.netlify/functions/get-substack-posts';

async function getJSON(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'QuiteFranklyApp/1.0 (freshness check)' } });
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return res.json();
}

const [archive, app] = await Promise.all([getJSON(ARCHIVE_URL), getJSON(APP_URL)]);
const missing = findMissingPosts(archive.posts, app.posts, { now: Date.now() });
if (missing.length > 0) {
  console.error(`App is missing ${missing.length} Substack post(s):`);
  for (const p of missing) console.error(`  ${p.post_date}  ${p.title}`);
  process.exit(1);
}
console.log('App has all recent Substack posts.');
