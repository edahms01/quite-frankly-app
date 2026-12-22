// What a video is doing right now, for its pill and meta line. `isLive` comes
// from the Home feed, `liveNow` from the archive (Watch).
const NEVER_AIRED_MS = 2 * 60 * 60 * 1000;

export function videoState(video, now = Date.now()) {
  if (video?.isLive || video?.liveNow) return 'live';
  if (video?.contentType !== 'upcoming') return null;
  const start = Date.parse(video.scheduledStartTime);
  return now - start > NEVER_AIRED_MS ? null : 'upcoming';
}

// VideoTypePill's `type`.
export function pillType(video, now = Date.now()) {
  const state = videoState(video, now);
  if (state === 'live') return 'onair';
  if (state === 'upcoming') return 'upcoming';
  return video?.contentType === 'upcoming' ? undefined : video?.contentType;
}

// null = show the usual "x ago" line.
export function videoStatusLabel(video, now = Date.now()) {
  const state = videoState(video, now);
  if (state === 'live') return 'Live now';
  if (state !== 'upcoming') return null;
  const minutes = Math.ceil((Date.parse(video.scheduledStartTime) - now) / 60000);
  if (!(minutes > 0)) return 'Starting soon';
  return `Starts in ${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
