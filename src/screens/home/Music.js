import { Linking, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { WebView } from 'react-native-webview';
import * as WebBrowser from 'expo-web-browser';
import { colors, fontFamily, fontSize, radius, spacing } from '../../theme';
import { button, buttonText } from '../../design/qf-presets';
import BackHeader from '../../components/BackHeader';
import Section from '../../components/Section';
import { bandcampNavigation, BANDCAMP_ALBUM_URL, bandcampEmbedHeight, BANDCAMP_EMBED_URL } from '../../lib/bandcampEmbed';

const SPOTIFY_PLAYLIST_ID = '1bpbozIzTEHbvtVRf8nyyI';
const SPOTIFY_PLAYLIST_URL = `https://open.spotify.com/playlist/${SPOTIFY_PLAYLIST_ID}`;
// Spotify's official iframe embed (theme=0 = dark). Logged-out viewers get
// 30s previews in the embed; the "Open in Spotify" button is the full-play path.
const SPOTIFY_EMBED_URL = `https://open.spotify.com/embed/playlist/${SPOTIFY_PLAYLIST_ID}?utm_source=generator&theme=0`;

// Only the player loads in the card; its Buy, share and title links open in the in-app browser.
function onBandcampRequest(request) {
  const action = bandcampNavigation(request.url);
  if (action === 'browser') WebBrowser.openBrowserAsync(request.url, { dismissButtonStyle: 'close' });
  return action === 'stay';
}

export default function Music({ navigation }) {
  const { width: windowWidth } = useWindowDimensions();
  return (
    <ScrollView style={styles.container}>
      <BackHeader title="Jam" navigation={navigation} />
      <View style={styles.body}>
        <Section title="Quite Frankly Show Playlist">
          <View style={[styles.playerCard, styles.spotifyCard]}>
            <WebView
              source={{ uri: SPOTIFY_EMBED_URL }}
              style={styles.webview}
              nestedScrollEnabled
            />
          </View>
          <Text style={styles.caption}>Previews only here. Open in Spotify for full songs.</Text>
          <TouchableOpacity
            style={styles.linkButton}
            onPress={() => Linking.openURL(SPOTIFY_PLAYLIST_URL)}
          >
            <Text style={styles.linkButtonText}>Open in Spotify</Text>
          </TouchableOpacity>
        </Section>

        <Section title="Set the Charge">
          <View style={[styles.playerCard, { height: bandcampEmbedHeight(windowWidth - 2 * spacing.md) }]}>
            <WebView
              source={{ uri: BANDCAMP_EMBED_URL }}
              style={styles.webview}
              scrollEnabled={false}
              onShouldStartLoadWithRequest={onBandcampRequest}
              setSupportMultipleWindows={false}
            />
          </View>
          <Text style={styles.caption}>Powered by Bandcamp</Text>
          <TouchableOpacity
            style={styles.linkButton}
            onPress={() => Linking.openURL(BANDCAMP_ALBUM_URL)}
          >
            <Text style={styles.linkButtonText}>Open in Bandcamp</Text>
          </TouchableOpacity>
        </Section>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surfaceGround,
  },
  body: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.lg,
    gap: spacing.xl,
  },
  playerCard: {
    width: '100%',
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surfaceCard,
  },
  spotifyCard: {
    height: 152,
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  linkButton: button,
  linkButtonText: buttonText,
  caption: {
    color: colors.inkMuted,
    fontFamily: fontFamily.regular,
    fontSize: fontSize.sm,
    textAlign: 'center',
  },
});
