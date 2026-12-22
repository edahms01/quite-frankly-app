import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '../../theme';
import BackHeader from '../../components/BackHeader';
import DestinationCard from '../../components/DestinationCard';
import GameWindow from '../../components/games/GameWindow';
import { GAMES } from '../../games';
import { useAudioPlayer } from '../../context/AudioPlayerContext';
import { MINI_PLAYER_HEIGHT } from '../../components/MiniPlayer';

// Standalone Games screen (Home slot 9): the grid itself *is* the picker
// (no GameTray here — that's for interrupting a video page), so tapping a
// tile sets activeGame directly. There is no video here, so no avoidRect and
// the window moves over the whole screen, header included: the game layer
// covers the screen from below the status bar (touches up there are lost to
// the system) down to the tab bar, which this stack screen renders above per
// MainTabNavigator. MiniPlayer overlays outside the navigator, so its height
// is subtracted separately. `hidden` is driven by focus only (isFocused) —
// this screen has no fullscreen/orientation concept, but a Snake tick left
// running while blurred (e.g. switching tabs) is the same bug VideoPlayer.js
// has, so it needs the same useIsFocused fix.
export default function Games({ navigation }) {
  const [activeGame, setActiveGame] = useState(null);
  const [screenLayout, setScreenLayout] = useState(null);
  const insets = useSafeAreaInsets();
  // Which games' controls splash has already been dismissed this
  // screen-visit — see VideoPlayer.js for the full rationale (same pattern,
  // used identically on both screens that own a GameWindow).
  const [seenGames, setSeenGames] = useState(() => new Set());
  const { currentTrack } = useAudioPlayer();
  const isFocused = useIsFocused();
  // MiniPlayer renders as an absolute overlay outside the navigator (see
  // App.js), docked above the tab bar, once a podcast track is loaded —
  // screenLayout already excludes the tab bar itself but has no idea
  // MiniPlayer exists, so its height must be subtracted here too or the
  // window ends up underneath it.
  const miniPlayerHeight = currentTrack ? MINI_PLAYER_HEIGHT : 0;

  // A different tile than the one currently open silently discards
  // in-progress state — same confirmation GameWindow's own Restart uses.
  // Re-tapping the already-open game's own tile is a no-op, no confirmation.
  function handleSelectGame(game) {
    if (activeGame && activeGame.id !== game.id) {
      Alert.alert('Start a different game?', 'This clears your current progress.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Start', style: 'destructive', onPress: () => setActiveGame(game) },
      ]);
      return;
    }
    setActiveGame(game);
  }

  return (
    <View style={styles.container} onLayout={(e) => setScreenLayout(e.nativeEvent.layout)}>
      <BackHeader navigation={navigation} title="Play" />

      <View style={styles.body}>
        <View style={styles.grid}>
          {GAMES.map((game) => (
            <DestinationCard
              key={game.id}
              Icon={game.Icon}
              label={game.label}
              onPress={() => handleSelectGame(game)}
            />
          ))}
        </View>

      </View>

      {activeGame && screenLayout ? (
        <View pointerEvents="box-none" style={[styles.gameLayer, { top: insets.top }]}>
          <GameWindow
            game={activeGame}
            screenBounds={{ width: screenLayout.width, height: screenLayout.height - insets.top - miniPlayerHeight }}
            avoidRect={null}
            hidden={!isFocused}
            onClose={() => setActiveGame(null)}
            showSplash={!seenGames.has(activeGame.id)}
            onDismissSplash={() => setSeenGames((prev) => new Set(prev).add(activeGame.id))}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surfaceGround,
  },
  gameLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  body: {
    flex: 1,
    padding: spacing.md,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
});
