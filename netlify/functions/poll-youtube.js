import { XMLParser } from 'fast-xml-parser';
import { getJSON, setJSON } from './lib/blobs.js';
import { appendRow, getColumn } from './lib/sheets.js';
import { filterNewByKey } from './lib/idempotency.js';
import { getTokensForPreference, sendExpoPushBatch } from './lib/push.js';
import { CHANNEL_ID, classifyVideo, mergeVideosById, parseISO8601Duration } from './lib/youtube.js';
import { refreshBroadcasts, syncLiveState } from './lib/broadcasts.js';
import { secondsToTimestamp } from './lib/duration.js';
import { sanitizeDescription } from '../../src/lib/sanitizeDescription.js';

export const config = { schedule: '*/5 * * * *' };

const FEED_URL = `https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL_ID}`;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '',
  removeNSPrefix: true,
});

function normalizeEntry(entry) {
  const id = entry.videoId;
  const thumbnail = entry.group?.thumbnail;
  return {
    id,
    title: entry.title,
    publishedAt: entry.published,
    thumbnailUrl: thumbnail?.url ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  };
}

async function notifyNewVideos(items) {
  const tokens = await getTokensForPreference('video');
  for (const item of items) {
    await sendExpoPushBatch(tokens, {
      title: 'New video from Quite Frankly',
      body: sanitizeDescription(item.title) || 'Watch now',
    });
  }
}

async function fetchFeedItems(fetchFn) {
  try {
    const response = await fetchFn(FEED_URL);
    if (!response.ok) {
      console.error(`Feed request failed: ${response.status}`);
      return null;
    }
    const parsed = parser.parse(await response.text());
    const entries = parsed.feed?.entry ?? [];
    return (Array.isArray(entries) ? entries : [entries]).map(normalizeEntry);
  } catch (err) {
    console.error('Feed request failed', err.message);
    return null;
  }
}

// null = the lookup itself failed.
async function fetchVideoDetails(fetchFn, apiKey, ids) {
  try {
    const res = await fetchFn(`https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,liveStreamingDetails&id=${ids.join(',')}&key=${apiKey}`);
    if (!res.ok) {
      console.error(`videos.list enrichment failed: ${res.status}`);
      return null;
    }
    const data = await res.json();
    return new Map((data.items ?? []).map((v) => [v.id, v]));
  } catch (err) {
    console.error('videos.list enrichment failed', err.message);
    return null;
  }
}

export async function runPollYouTube({
  fetchFn = fetch,
  getJSONFn = getJSON,
  setJSONFn = setJSON,
  getColumnFn = getColumn,
  appendRowFn = appendRow,
  notifyFn = notifyNewVideos,
  apiKey = process.env.YOUTUBE_LIVE_STATUS_API_KEY,
  now = Date.now,
} = {}) {
  // A feed outage must not stop the on-air check on streams already known.
  const items = await fetchFeedItems(fetchFn);
  const existingArchive = await getJSONFn('qf-youtube-archive', 'episodes', []);

  // The sheet is only read when the feed holds something the archive doesn't.
  const archivedIds = new Set(existingArchive.map((v) => v.id));
  const unknown = (items ?? []).filter((item) => !archivedIds.has(item.id));
  const newItems = unknown.length > 0
    ? filterNewByKey(await getColumnFn('youtube rss', 'C'), unknown, (item) => item.id)
    : [];

  let detailsById = new Map();
  if (newItems.length > 0 && apiKey) {
    detailsById = await fetchVideoDetails(fetchFn, apiKey, newItems.map((item) => item.id));
  } else if (newItems.length > 0) {
    console.warn('YOUTUBE_LIVE_STATUS_API_KEY not set; falling back to default classification for new videos');
  }

  const newArchiveItems = [];
  for (const item of newItems) {
    const video = detailsById?.get(item.id);
    // Appending to the sheet marks a video as done for good, so one YouTube
    // couldn't describe is left for the next run.
    if (apiKey && !video) continue;
    let contentType = 'video';
    let durationSeconds = 0;
    let description = '';
    let scheduledStartTime = null;
    if (video) {
      durationSeconds = parseISO8601Duration(video.contentDetails.duration);
      description = video.snippet.description ?? '';
      scheduledStartTime = video.liveStreamingDetails?.scheduledStartTime ?? null;
      const hasLiveStreamingDetails = 'liveStreamingDetails' in video;
      try {
        contentType = await classifyVideo({
          videoId: item.id,
          durationSeconds,
          liveBroadcastContent: video.snippet.liveBroadcastContent,
          hasLiveStreamingDetails,
        });
      } catch (err) {
        console.error(`classifyVideo failed for ${item.id}, defaulting to 'video':`, err.message);
        // contentType stays at its 'video' default — durationSeconds/description are unaffected.
      }
    }
    const url = `https://www.youtube.com/watch?v=${item.id}`;
    const lastSyncedAt = new Date().toISOString();
    await appendRowFn('youtube rss', [
      item.title,
      url,
      item.id,
      contentType,
      item.publishedAt,
      durationSeconds,
      secondsToTimestamp(durationSeconds),
      description,
      item.thumbnailUrl,
      lastSyncedAt,
    ]);
    newArchiveItems.push({
      id: item.id,
      title: item.title,
      url,
      contentType,
      publishedAt: item.publishedAt,
      durationSeconds,
      durationTimestamp: secondsToTimestamp(durationSeconds),
      description,
      thumbnailUrl: item.thumbnailUrl,
      lastSyncedAt,
      scheduledStartTime,
    });
  }

  const merged = newArchiveItems.length > 0
    ? mergeVideosById(existingArchive, newArchiveItems)
    : existingArchive;
  const refreshed = await refreshBroadcasts({ archive: merged, apiKey, fetchFn, now: now() });
  const archive = refreshed.archive;
  if (newArchiveItems.length > 0 || refreshed.changed) {
    await setJSONFn('qf-youtube-archive', 'episodes', archive);
  }

  // Watch reads the archive directly; this keeps Home's card and the on-air
  // flag current. Selection rules live in lib/youtube.js's pickMostRecent.
  const { isLive } = await getJSONFn('qf-live-status', 'status', { isLive: false });
  await syncLiveState({ items: items ?? archive, archive, twitchLive: isLive, now: now(), setJSONFn });

  // Twitch EventSub is the only live-alert source — never push a "new video"
  // notification for a stream or a scheduled placeholder.
  const itemsToNotify = newArchiveItems.filter(
    (item) => item.contentType !== 'upcoming' && item.contentType !== 'live'
  );
  if (itemsToNotify.length > 0) {
    try {
      await notifyFn(itemsToNotify);
    } catch (err) {
      console.error('Push notification step failed for new videos', err);
    }
  }

  return { ok: true, cached: items?.length ?? 0, newRows: newArchiveItems.length };
}

export default async () => {
  const result = await runPollYouTube();
  return new Response(JSON.stringify(result), {
    headers: { 'Content-Type': 'application/json' },
  });
};
