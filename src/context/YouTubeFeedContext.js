import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL;
const POLL_INTERVAL_MS = 180000; // 3 min — see plan doc for quota reasoning

// gridItems isn't part of this state — Watch.js reads straight from the
// archive (get-youtube-episodes.js), not this cache; mostRecent stays here
// because Home.js's "Most Recent" card needs it. isLive (the ON AIR signal)
// arrives in the same response, so the card and the badge can't drift apart.
const YouTubeFeedContext = createContext({
  mostRecent: null,
  isLive: false,
  loading: true,
  error: null,
  refetch: async () => {},
});

export function YouTubeFeedProvider({ children }) {
  const [state, setState] = useState({ mostRecent: null, isLive: false, loading: true, error: null });
  const mountedRef = useRef(true);

  const fetchFeed = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/.netlify/functions/get-youtube-feed`);
      if (!response.ok) throw new Error(`Feed request failed: ${response.status}`);
      const feed = await response.json();
      if (mountedRef.current) {
        setState({ mostRecent: feed.mostRecent, isLive: Boolean(feed.isLive), loading: false, error: null });
      }
    } catch (error) {
      if (mountedRef.current) {
        // A failed refresh keeps the card already on screen.
        setState((prev) => ({ ...prev, loading: false, error: prev.mostRecent ? null : error.message }));
      }
    }
  }, []);

  // One app-wide poll, above NavigationContainer, so it gates on AppState
  // (foreground only) rather than screen focus, and refetches immediately on
  // foreground.
  useEffect(() => {
    mountedRef.current = true;
    let intervalId = null;

    const start = () => {
      if (intervalId) return;
      fetchFeed();
      intervalId = setInterval(fetchFeed, POLL_INTERVAL_MS);
    };
    const stop = () => {
      if (intervalId) clearInterval(intervalId);
      intervalId = null;
    };

    // Not `=== 'active'`: the state can still be unknown during a cold start.
    if (AppState.currentState !== 'background') start();
    const sub = AppState.addEventListener('change', (next) => (next === 'active' ? start() : stop()));

    return () => {
      mountedRef.current = false;
      stop();
      sub.remove();
    };
  }, [fetchFeed]);

  return (
    <YouTubeFeedContext.Provider value={{ ...state, refetch: fetchFeed }}>
      {children}
    </YouTubeFeedContext.Provider>
  );
}

export function useYouTubeFeed() {
  return useContext(YouTubeFeedContext);
}
