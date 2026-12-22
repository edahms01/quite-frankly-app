import { StyleSheet, View } from 'react-native';
import { spacing } from '../theme';
import { useYouTubeFeed } from '../context/YouTubeFeedContext';
import OnAirBadge from './OnAirBadge';
import UpcomingCountdown from './UpcomingCountdown';

// The "Live in:" countdown and the ON AIR sign, side by side. Every header uses this, so they sit
// in the same place on every screen. The feed is the app-wide poll, so this adds no requests.
export default function HeaderStatus() {
  const { mostRecent } = useYouTubeFeed();
  return (
    <View style={styles.row}>
      <UpcomingCountdown scheduledStartTime={mostRecent?.scheduledStartTime} />
      <OnAirBadge />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
});
