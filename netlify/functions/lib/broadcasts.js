// Keeps the archive's view of streams in step with YouTube: what is on air,
// what ended, reschedules and deletions. Shared by poll-youtube (every run)
// and twitch-webhook (the moment Twitch reports a change).
import { getJSON, setJSON } from './blobs.js';
import {
  buildFeedCache,
  classifyVideo,
  findOnAir,
  parseISO8601Duration,
  pickMostRecent,
} from './youtube.js';
import { secondsToTimestamp } from './duration.js';

// Streams this recent are still re-checked (late deletions, real durations).
const RECHECK_AGE_MS = 7 * 24 * 60 * 60 * 1000;
// videos.list takes 50 ids per call (1 quota unit).
const MAX_IDS = 50;
// An on-air flag older than this means the poller has stopped; ignore it.
const YOUTUBE_STALE_MS = 20 * 60 * 1000;

export function broadcastsToRecheck(archive, now = Date.now()) {
  const recent = (entry) =>
    [entry.publishedAt, entry.scheduledStartTime].some((t) => t && now - Date.parse(t) <= RECHECK_AGE_MS);
  const urgent = archive.filter((v) => v.liveNow || (v.contentType === 'upcoming' && (!v.unavailable || recent(v))));
  const others = archive.filter((v) => !urgent.includes(v) && v.contentType === 'live' && recent(v));
  return [...urgent, ...others].slice(0, MAX_IDS);
}

// One archive entry updated from its videos.list record (undefined = YouTube
// no longer returns it).
async function applyVideoStatus(entry, video) {
  if (!video) return { ...entry, unavailable: true, liveNow: false };

  const next = { ...entry };
  if (next.unavailable) next.unavailable = false;

  const content = video.snippet.liveBroadcastContent;
  const details = video.liveStreamingDetails;
  const durationSeconds = parseISO8601Duration(video.contentDetails.duration);
  // A real live stream reports no duration; a premiere of a finished video
  // also says 'live' but already has one.
  const liveNow = content === 'live' && durationSeconds === 0;
  if (content === 'live' || next.liveNow !== undefined) next.liveNow = liveNow;

  if (details?.scheduledStartTime) next.scheduledStartTime = details.scheduledStartTime;
  if (details?.actualStartTime) next.actualStartTime = details.actualStartTime;
  if (details?.actualEndTime) {
    next.ended = true;
    if (durationSeconds > 0) {
      next.durationSeconds = durationSeconds;
      next.durationTimestamp = secondsToTimestamp(durationSeconds);
    }
  }

  if (entry.contentType === 'upcoming' && content !== 'upcoming') {
    next.contentType = await classifyVideo({
      videoId: entry.id,
      durationSeconds,
      liveBroadcastContent: content,
      hasLiveStreamingDetails: 'liveStreamingDetails' in video,
    });
    // publishedAt was the placeholder's creation time; Watch sorts on it.
    if (details?.actualStartTime) next.publishedAt = details.actualStartTime;
  }
  return next;
}

// Returns { archive, changed }. A failed lookup leaves everything as it was.
export async function refreshBroadcasts({ archive, apiKey, fetchFn = fetch, now = Date.now() }) {
  const unchanged = { archive, changed: false };
  const targets = broadcastsToRecheck(archive, now);
  if (targets.length === 0) return unchanged;
  if (!apiKey) {
    console.warn('YOUTUBE_LIVE_STATUS_API_KEY not set; skipping stream status check');
    return unchanged;
  }

  let videos;
  try {
    const ids = targets.map((v) => v.id).join(',');
    const res = await fetchFn(`https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,liveStreamingDetails&id=${ids}&key=${apiKey}`);
    if (!res.ok) throw new Error(`status ${res.status}`);
    const data = await res.json();
    videos = new Map((data.items ?? []).map((v) => [v.id, v]));
  } catch (err) {
    console.error('videos.list stream check failed:', err.message);
    return unchanged;
  }

  const updates = new Map();
  for (const entry of targets) {
    try {
      const next = await applyVideoStatus(entry, videos.get(entry.id));
      if (JSON.stringify(next) !== JSON.stringify(entry)) updates.set(entry.id, next);
    } catch (err) {
      console.error(`stream check failed for ${entry.id}:`, err.message);
    }
  }
  if (updates.size === 0) return unchanged;

  const nextArchive = archive
    .map((entry) => updates.get(entry.id) ?? entry)
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
  return { archive: nextArchive, changed: true };
}

export function isOnAir({ twitch, youtube, now = Date.now() }) {
  if (twitch?.isLive) return true;
  return Boolean(youtube?.videoId) && now - Date.parse(youtube.checkedAt) <= YOUTUBE_STALE_MS;
}

// Writes YouTube's on-air flag and Home's card from the same data.
export async function syncLiveState({ items, archive, twitchLive, now = Date.now(), setJSONFn = setJSON }) {
  await setJSONFn('qf-live-status', 'youtube', {
    videoId: findOnAir(archive)?.id ?? null,
    checkedAt: new Date(now).toISOString(),
  });
  const item = pickMostRecent({ items, archive, isLive: twitchLive, now });
  if (!item) return;
  await setJSONFn('qf-youtube-cache', 'feed', buildFeedCache(item, archive, new Date(now).toISOString(), { twitchLive, now }));
}

// The webhook's version: check known streams with YouTube, then publish.
export async function recheckNow({ twitchLive }) {
  const existing = await getJSON('qf-youtube-archive', 'episodes', []);
  const { archive, changed } = await refreshBroadcasts({ archive: existing, apiKey: process.env.YOUTUBE_LIVE_STATUS_API_KEY });
  if (changed) await setJSON('qf-youtube-archive', 'episodes', archive);
  await syncLiveState({ items: archive, archive, twitchLive });
}
