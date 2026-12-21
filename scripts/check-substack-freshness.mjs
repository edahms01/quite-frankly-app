// Fails when the Substack poller has stopped working, so it gets noticed. Run
// daily by .github/workflows/substack-freshness.yml. Asks only our own site:
// Substack answers GitHub's runners with 403. No dependencies, so the workflow
// needs no install step.
import { pollerProblem } from './lib/substackFreshness.mjs';

const STATUS_URL = 'https://quite-frankly-app.netlify.app/.netlify/functions/get-substack-posts?status';

const res = await fetch(STATUS_URL);
if (!res.ok) throw new Error(`${STATUS_URL} -> ${res.status}`);
const problem = pollerProblem(await res.json(), { now: Date.now() });
if (problem) {
  console.error(`${problem} Check the poll-substack function logs in Netlify.`);
  process.exit(1);
}
console.log('Substack poller is healthy.');
