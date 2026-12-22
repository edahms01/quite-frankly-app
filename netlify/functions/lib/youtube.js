export const CHANNEL_ID = 'UCtB5nbKHYsX8EGIk9cOevaQ';

// Parses ISO 8601 duration ("PT4M13S", "PT1H2M3S", "PT45S") to whole seconds.
export function parseISO8601Duration(duration) {
  const match = String(duration).match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return 0;
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  return hours * 3600 + minutes * 60 + seconds;
}

export async function classifyVideo({ videoId, durationSeconds, liveBroadcastContent, hasLiveStreamingDetails }) {
  // 'upcoming' is a pre-loaded/scheduled broadcast that hasn't actually
  // started — kept distinct from 'live' so callers (Home's Most Recent
  // selection, the new-video push) can treat "not real yet" differently
  // from a genuinely live or already-aired stream.
  if (liveBroadcastContent === 'upcoming') {
    return 'upcoming';
  }
  if (liveBroadcastContent === 'live' || hasLiveStreamingDetails) {
    return 'live';
  }
  // Shorts have a hard 180s format ceiling (raised from 60s, Oct 2024) — YouTube's
  // own rule, not a guess. Skips the HTTP check below for the vast majority of a
  // podcast channel's uploads (anything over 3 minutes can't be a Short, period).
  if (durationSeconds > 180) return 'video';
  return (await isShort(videoId)) ? 'short' : 'video';
}

async function isShort(videoId) {
  const res = await fetch(`https://www.youtube.com/shorts/${videoId}`, { method: 'HEAD', redirect: 'manual' });
  return res.status === 200; // 3xx = redirected to /watch = not actually a Short
}

// A scheduled stream takes over Home's card this long before its start time...
export const UPCOMING_WINDOW_MS = 90 * 60 * 1000;
// ...and gives it back this long after, if it never actually aired.
export const LATE_START_GRACE_MS = 2 * 60 * 60 * 1000;

// Videos YouTube no longer returns (deleted/private) are kept in the archive
// but never shown or picked; lib/broadcasts.js sets the flag.
export function visibleEpisodes(archive) {
  return archive.filter((entry) => !entry.unavailable);
}

function airedAt(item, archived) {
  return Date.parse(archived?.actualStartTime ?? item.publishedAt);
}

// Picks Home's "Most Recent" item from `items` (RSS entries or archive
// entries) when nothing is on air. getArchived(id) looks up the item's archive
// record (contentType, scheduledStartTime, actualStartTime).
//
// A scheduled stream inside its takeover window wins outright (a Short posted
// while the placeholder sits waiting shouldn't bump it). Otherwise the newest
// item that isn't 'upcoming', dating a stream by when it actually aired. A
// placeholder with no scheduledStartTime is never prioritized.
export function pickMostRecentItem(items, getArchived, now = Date.now()) {
  const visible = items.filter((item) => !getArchived(item.id)?.unavailable);
  const dueSoon = visible.find((item) => {
    const archived = getArchived(item.id);
    if (archived?.contentType !== 'upcoming' || !archived.scheduledStartTime) return false;
    const untilStart = new Date(archived.scheduledStartTime).getTime() - now;
    return untilStart <= UPCOMING_WINDOW_MS && untilStart >= -LATE_START_GRACE_MS;
  });
  if (dueSoon) return dueSoon;
  const real = visible.filter((item) => getArchived(item.id)?.contentType !== 'upcoming');
  if (real.length === 0) return visible[0] ?? null;
  return real.reduce((best, item) =>
    airedAt(item, getArchived(item.id)) > airedAt(best, getArchived(best.id)) ? item : best
  );
}

// Tonight's show, for when Twitch reports live but YouTube hasn't been seen on
// air yet: the 'upcoming' or 'live' stream, not already ended, whose
// scheduledStartTime is closest to now within TONIGHTS_STREAM_WINDOW_MS.
export const TONIGHTS_STREAM_WINDOW_MS = 6 * 60 * 60 * 1000;

export function pickTonightsStream(archive, now = Date.now()) {
  let best = null;
  let bestDistance = Infinity;
  for (const entry of visibleEpisodes(archive)) {
    if ((entry.contentType !== 'upcoming' && entry.contentType !== 'live') || !entry.scheduledStartTime) continue;
    if (entry.ended) continue;
    const distance = Math.abs(new Date(entry.scheduledStartTime).getTime() - now);
    if (distance <= TONIGHTS_STREAM_WINDOW_MS && distance < bestDistance) {
      best = entry;
      bestDistance = distance;
    }
  }
  return best;
}

// The stream YouTube itself reports as broadcasting right now, if any.
export function findOnAir(archive) {
  const startOf = (entry) => Date.parse(entry.actualStartTime ?? entry.scheduledStartTime ?? entry.publishedAt) || 0;
  return visibleEpisodes(archive)
    .filter((entry) => entry.liveNow)
    .reduce((best, entry) => (!best || startOf(entry) > startOf(best) ? entry : best), null);
}

// Home's "Most Recent" selection, in priority order:
//   1. YouTube says a stream is on air -> that stream.
//   2. Twitch says live -> tonight's stream (YouTube may not be checked yet).
//   3. Otherwise pickMostRecentItem: a stream about to start, else newest video.
// `isLive` is the Twitch signal.
export function pickMostRecent({ items, archive, isLive = false, now = Date.now() }) {
  const current = findOnAir(archive) ?? (isLive ? pickTonightsStream(archive, now) : null);
  if (current) return items.find((item) => item.id === current.id) ?? current;
  const archiveById = new Map(archive.map((entry) => [entry.id, entry]));
  return pickMostRecentItem(items, (id) => archiveById.get(id), now);
}

// The one place the qf-youtube-cache 'feed' shape is defined. `item` may be an
// RSS item or an archive entry; description/contentType/scheduledStartTime
// always come from the archive. mostRecent.isLive drives the card's pill, so
// the video and its label come from the same answer.
export function buildFeedCache(item, archive, updatedAt = new Date().toISOString(), { twitchLive = false, now = Date.now() } = {}) {
  if (!item) return { mostRecent: null, updatedAt };
  const archived = archive.find((entry) => entry.id === item.id);
  const isLive = Boolean(archived?.liveNow) || (twitchLive && pickTonightsStream(archive, now)?.id === item.id);
  return {
    mostRecent: {
      id: item.id,
      title: item.title,
      publishedAt: archived?.actualStartTime ?? item.publishedAt,
      thumbnailUrl: item.thumbnailUrl,
      description: archived?.description ?? '',
      contentType: archived?.contentType,
      scheduledStartTime: archived?.scheduledStartTime ?? null,
      isLive,
    },
    updatedAt,
  };
}

// Same guid-keyed merge pattern as lib/soundcloud.js's mergeEpisodesByGuid,
// but keyed on video id and applied to the YouTube archive shape.
export function mergeVideosById(existing, incoming) {
  const existingById = new Map(existing.map((v) => [v.id, v]));
  for (const item of incoming) {
    existingById.set(item.id, item);
  }
  return Array.from(existingById.values()).sort(
    (a, b) => new Date(b.publishedAt) - new Date(a.publishedAt)
  );
}
