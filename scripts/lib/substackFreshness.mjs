// Has the Substack poller worked recently?
const MAX_AGE_MS = 3 * 60 * 60 * 1000; // hourly poll, plus slack

export function pollerProblem(status, { now, maxAgeMs = MAX_AGE_MS }) {
  const last = Date.parse(status?.lastSuccessAt ?? '');
  if (!Number.isFinite(last)) return 'The Substack poller has never recorded a successful run.';
  if (now - last > maxAgeMs) return `The Substack poller has not succeeded since ${status.lastSuccessAt}.`;
  return null;
}
