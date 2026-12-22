import { getJSON } from './lib/blobs.js';
import { isOnAir } from './lib/broadcasts.js';

export default async () => {
  const twitch = await getJSON('qf-live-status', 'status', { isLive: false, checkedAt: null });
  const youtube = await getJSON('qf-live-status', 'youtube', null);
  return new Response(JSON.stringify({ ...twitch, isLive: isOnAir({ twitch, youtube }) }), {
    headers: { 'Content-Type': 'application/json' },
  });
};
