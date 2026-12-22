import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  setAudioModeAsync,
  useAudioPlayer as useExpoAudioPlayer,
  useAudioPlayerStatus,
} from 'expo-audio';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { lockScreenMetadata } from '../lib/lockScreenArtwork';
import { upgradeToHttps } from '../lib/mediaUrl';
import { isAtEnd, nextSpeed, parsePositions, parseSpeed, rememberPosition, skipTarget } from '../lib/podcastPlayback';
import { loadLockScreenArtwork } from '../lib/lockScreenArtworkNative';

const SPEED_KEY = 'qf_podcast_speed';
const POSITIONS_KEY = 'qf_podcast_positions';
const SAVE_EVERY_SECONDS = 5;

const AudioPlayerContext = createContext({
  currentTrack: null,
  playbackState: 'idle',
  position: 0,
  duration: 0,
  error: null,
  activeSource: null,
  play: () => {},
  pause: () => {},
  togglePlayPause: () => {},
  seekTo: () => {},
  skipBy: () => {},
  speed: 1,
  cycleSpeed: () => {},
  setVideoActive: () => {},
});

export function AudioPlayerProvider({ children }) {
  const player = useExpoAudioPlayer();
  const status = useAudioPlayerStatus(player);
  const [currentTrack, setCurrentTrack] = useState(null);
  // Shared with video screens (see useVideoActiveSource) so podcast and
  // video playback stay mutually exclusive — 'podcast' | 'video' | null.
  const [activeSource, setActiveSource] = useState(null);

  // Lock-screen artwork = the app icon, copied to a file:// URL on Android release builds (see src/lib/lockScreenArtwork.js).
  // Resolved once at start-up; null (not ready / failed) just means no artwork, never an error.
  const artworkUriRef = useRef(null);
  useEffect(() => {
    let alive = true;
    loadLockScreenArtwork().then((uri) => {
      if (alive) artworkUriRef.current = uri;
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    // doNotMix is required for setActiveForLockScreen to work (per expo-audio docs).
    setAudioModeAsync({
      shouldPlayInBackground: true,
      playsInSilentMode: true,
      interruptionMode: 'doNotMix',
    });
  }, []);

  // Speed and per-episode positions live on this phone only. Storage is a nicety: a failed read or write is ignored.
  const [speed, setSpeed] = useState(1);
  const speedRef = useRef(speed);
  const positionsRef = useRef({});
  const trackRef = useRef(null);
  const resumeAtRef = useRef(null); // seconds to jump to once the new episode has loaded
  const lastSavedRef = useRef(0);

  useEffect(() => {
    AsyncStorage.getItem(SPEED_KEY)
      .then((text) => {
        speedRef.current = parseSpeed(text);
        setSpeed(speedRef.current);
      })
      .catch(() => {});
    AsyncStorage.getItem(POSITIONS_KEY)
      .then((text) => {
        positionsRef.current = { ...parsePositions(text), ...positionsRef.current };
      })
      .catch(() => {});
  }, []);

  // Reads the native player, not `status`: right after a track change `status` can still describe the old one.
  const savePosition = useCallback(
    (position = player.currentTime) => {
      const guid = trackRef.current?.guid;
      if (!guid || resumeAtRef.current !== null || !player.isLoaded) return;
      lastSavedRef.current = position;
      const next = rememberPosition(positionsRef.current, guid, position, player.duration);
      if (next === positionsRef.current) return;
      positionsRef.current = next;
      AsyncStorage.setItem(POSITIONS_KEY, JSON.stringify(next)).catch(() => {});
    },
    [player]
  );

  useEffect(() => {
    if (!trackRef.current) return;
    if (resumeAtRef.current !== null) {
      if (player.isLoaded && player.duration > 0) {
        lastSavedRef.current = resumeAtRef.current;
        player.seekTo(resumeAtRef.current);
        resumeAtRef.current = null;
      }
      return;
    }
    if (status.didJustFinish) savePosition(player.duration);
    else if (!status.playing || Math.abs(player.currentTime - lastSavedRef.current) >= SAVE_EVERY_SECONDS) savePosition();
  }, [status, player, savePosition]);

  const play = useCallback(
    (episode) => {
      if (!episode?.audioUrl) return;
      setActiveSource('podcast');
      if (currentTrack?.guid === episode.guid) {
        if (isAtEnd(player.currentTime, player.duration)) player.seekTo(0);
        player.play();
        return;
      }
      // Single track at a time — replace() swaps the loaded source outright, no queue.
      // https only: release builds block the cleartext hop in the tracker-wrapped feed URLs (see src/lib/mediaUrl.js)
      savePosition(); // where the outgoing episode got to
      resumeAtRef.current = positionsRef.current[episode.guid] ?? null;
      lastSavedRef.current = 0;
      trackRef.current = episode;
      player.replace({ uri: upgradeToHttps(episode.audioUrl) });
      player.setPlaybackRate(speedRef.current);
      setCurrentTrack(episode);
      // Android kills background audio after ~3 min without this — must be
      // called for every new track, not just once at app start.
      // Lock-screen metadata is a nicety: if native rejects it, playback must still start.
      try {
        player.setActiveForLockScreen(
          true,
          lockScreenMetadata({ title: episode.title, artworkUri: artworkUriRef.current }),
          { isLiveStream: false, showSeekForward: true, showSeekBackward: true }
        );
      } catch (err) {
        console.warn('setActiveForLockScreen failed', err);
      }
      player.play();
    },
    [currentTrack, player, savePosition]
  );

  const pause = useCallback(() => {
    player.pause();
  }, [player]);

  // setVideoActive must have a stable identity across renders — video
  // screens re-claim on mount via an effect keyed on it (see
  // useVideoActiveSource), and if it changed identity every time
  // status.playing flipped (e.g. right when a podcast resumes), that
  // effect would re-fire and immediately re-pause the podcast it was
  // just told to resume. Reading status/pause via refs avoids that.
  const statusPlayingRef = useRef(status.playing);
  statusPlayingRef.current = status.playing;
  const pauseRef = useRef(pause);
  pauseRef.current = pause;

  const setVideoActive = useCallback((isActive) => {
    if (isActive) {
      if (statusPlayingRef.current) pauseRef.current();
      setActiveSource('video');
    } else {
      // Only clear if video still owns the slot — a podcast may have
      // already reclaimed it (e.g. video's own unmount cleanup firing
      // after a podcast started), and this must not stomp on that.
      setActiveSource((prev) => (prev === 'video' ? null : prev));
    }
  }, []);

  const togglePlayPause = useCallback(() => {
    if (status.playing) {
      pause();
    } else if (currentTrack) {
      play(currentTrack);
    }
  }, [status.playing, currentTrack, pause, play]);

  const seekTo = useCallback(
    (seconds) => {
      resumeAtRef.current = null; // a manual seek wins over resuming
      player.seekTo(seconds);
    },
    [player]
  );

  const skipBy = useCallback(
    (delta) => seekTo(skipTarget(player.currentTime, player.duration, delta)),
    [player, seekTo]
  );

  const cycleSpeed = useCallback(() => {
    const next = nextSpeed(speedRef.current);
    speedRef.current = next;
    setSpeed(next);
    player.setPlaybackRate(next);
    AsyncStorage.setItem(SPEED_KEY, String(next)).catch(() => {});
  }, [player]);

  const playbackState = !currentTrack
    ? 'idle'
    : status.error
      ? 'error'
      : status.isBuffering
        ? 'buffering'
        : status.playing
          ? 'playing'
          : 'paused';

  const value = {
    currentTrack,
    playbackState,
    position: status.currentTime,
    duration: status.duration,
    error: status.error,
    activeSource,
    play,
    pause,
    togglePlayPause,
    seekTo,
    skipBy,
    speed,
    cycleSpeed,
    setVideoActive,
  };

  return <AudioPlayerContext.Provider value={value}>{children}</AudioPlayerContext.Provider>;
}

export function useAudioPlayer() {
  return useContext(AudioPlayerContext);
}
