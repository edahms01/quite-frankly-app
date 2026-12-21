// One-off: adds Substack posts the poller missed. Sends no notifications.
// Uses the logged-in, linked Netlify CLI for Blobs, so no token is handled here.
//
//   node scripts/backfill-substack.mjs --since 2026-10-31           (dry run)
//   node scripts/backfill-substack.mjs --since 2026-10-31 --write
//
// Aborts unless the stored list can be read, so a failed read can never be
// mistaken for an empty store and overwrite it.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runPollSubstack } from '../netlify/functions/poll-substack.js';
import { fetchArchivePage, SUBSTACK_POSTS_STORE, SUBSTACK_POSTS_KEY } from '../netlify/functions/lib/substack.js';
import { collectArchiveSince } from './lib/substackBackfill.mjs';

const args = process.argv.slice(2);
const write = args.includes('--write');
const since = args[args.indexOf('--since') + 1];
if (!args.includes('--since') || !since) {
  console.error('Usage: node scripts/backfill-substack.mjs --since YYYY-MM-DD [--write]');
  process.exit(1);
}

const netlify = (...cliArgs) => execFileSync('netlify', cliArgs, { stdio: ['ignore', 'pipe', 'inherit'] });

function withTempFile(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'substack-backfill-'));
  try {
    return fn(join(dir, 'value.json'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const readList = () => withTempFile((file) => {
  netlify('blobs:get', SUBSTACK_POSTS_STORE, SUBSTACK_POSTS_KEY, '--output', file);
  const list = JSON.parse(readFileSync(file, 'utf8'));
  if (!Array.isArray(list) || list.length === 0) throw new Error('Stored list is empty or not a list -- aborting.');
  return list;
});

const stored = readList();
const archive = await collectArchiveSince((cursor) => fetchArchivePage({}, { limit: 25, cursor }), since);

const result = await runPollSubstack({
  dryRun: !write,
  notify: false,
  timeGuardMs: Infinity,
  fetchArchiveFn: async () => archive,
  getJSONFn: async () => stored,
  setJSONFn: async (store, key, value) => withTempFile((file) => {
    writeFileSync(file, JSON.stringify(value));
    netlify('blobs:set', store, key, '--input', file, '--force');
  }),
  // Only reached if a stored free post has since gone paid.
  deleteFn: async (store, key) => netlify('blobs:delete', store, key, '--force'),
});

console.log(`${write ? 'Wrote' : 'Would write'} ${result.written} post(s), ${result.newPosts} new. Stored before: ${stored.length}.`);
if (result.bodyFailures > 0) {
  console.error(`${result.bodyFailures} body write(s) failed -- run again.`);
  process.exit(1);
}
