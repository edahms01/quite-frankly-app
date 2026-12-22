import { useYouTubeFeed } from './YouTubeFeedContext';

// The ON AIR signal rides on the feed response (see YouTubeFeedContext), so
// there is one poll and one source for both.
export function useLiveStatus() {
  const { isLive, loading, error } = useYouTubeFeed();
  return { isLive, loading, error };
}
