import { getJSON } from './lib/blobs.js';
import { isOnAir } from './lib/broadcasts.js';

export default async () => {
  const feed = await getJSON('qf-youtube-cache', 'feed', {
    mostRecent: null,
    updatedAt: null,
  });
  const twitch = await getJSON('qf-live-status', 'status', { isLive: false });
  const youtube = await getJSON('qf-live-status', 'youtube', null);

  return new Response(JSON.stringify({ ...feed, isLive: isOnAir({ twitch, youtube }) }), {
    headers: { 'Content-Type': 'application/json' },
  });
};
