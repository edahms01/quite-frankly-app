import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, Linking, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft } from 'lucide-react-native';
import { WebView } from 'react-native-webview';
import * as WebBrowser from 'expo-web-browser';
import { colors, spacing } from '../../theme';
import { useNetwork } from '../../context/NetworkContext';
import { useFeatureFlags } from '../../context/FeatureFlagsContext';
import BackHeader from '../../components/BackHeader';
import LoadingState from '../../components/LoadingState';
import ErrorState from '../../components/ErrorState';
import { APP_UA_NAME, ASKFRANKIE_ORIGIN, ASKFRANKIE_URL } from '../../config/askfrankie';
import { classifyRequest, HEADER_MERGE_SCRIPT, linkInjection, parsePageMessage } from '../../lib/askfrankieNav';
import { shouldRunAskFrankieHandoff } from '../../lib/featureFlags';
import { fetchLinkToken, getStoredEmail } from '../../lib/account';
import { keyboardOverlap } from '../../lib/keyboardOverlap';

// AskFrankie inside the app: the product site in a WebView (page opens in app layout: "?app=1" + the QFApp/ user agent). The page tells us when it has loaded
// ("ready", and whether it is signed in); a signed-in app user is then handed a short-lived signed login token so they never see a second sign-in. The token goes
// ONLY through injected JavaScript after load (never in a URL, never stored or logged here). On ANY failure the page shows its normal code sign-in and we just
// prefill the email (a hint: it may be unverified, the code is still required).

// Vertical middle of the page header's title row, measured on the live page: the back arrow is centred on it.
const PAGE_HEADER_CENTER = 40;
const BACK_SIZE = 40;

export default function AskFrankie({ navigation }) {
  const { isConnected } = useNetwork();
  const flags = useFeatureFlags();
  const { askfrankie_linked_login: linkedLoginOn } = flags;
  const webRef = useRef(null);
  const canGoBackRef = useRef(false);
  const suppressRelinkRef = useRef(false);   // the person signed out or deleted inside the page: do not sign them straight back in during this visit
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [headerMerged, setHeaderMerged] = useState(false);
  const insets = useSafeAreaInsets();
  // One header: the page's own, with our back arrow on it. Until the page confirms (or if it cannot load) the app's bar stays.
  const oneHeader = headerMerged && isConnected && !error;

  const retry = () => { setError(false); setLoading(true); setHeaderMerged(false); setReloadKey((k) => k + 1); };

  // Android hardware back: step back inside the page first, leave the screen when there is nothing left to go back to.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBackRef.current && webRef.current) { webRef.current.goBack(); return true; }
      return false;
    });
    return () => sub.remove();
  }, []);

  const handshake = useCallback(async () => {
    const email = (await getStoredEmail().catch(() => null)) || '';
    const linkToken = linkedLoginOn && !suppressRelinkRef.current ? await fetchLinkToken() : null;
    let detail = null;
    if (linkToken) detail = { type: 'link', token: linkToken, ...(email ? { email } : {}) };
    else if (email) detail = { type: 'prefill', email };
    if (detail && webRef.current) webRef.current.injectJavaScript(linkInjection(detail));
  }, [linkedLoginOn]);

  const onMessage = (event) => {
    const { data, url } = event.nativeEvent;
    const msg = parsePageMessage(data, url, ASKFRANKIE_ORIGIN);      // only the chat origin, only the fixed message types
    if (!msg) return;
    if (msg.type === 'header') { setHeaderMerged(msg.merged); return; }
    if (msg.type === 'deleted' || msg.type === 'signedOut') { suppressRelinkRef.current = true; return; }
    // No login handoff (link token or email prefill) unless the `accounts` flag is on: the page then runs as a guest.
    if (msg.type === 'ready' && !msg.signedIn && shouldRunAskFrankieHandoff(flags)) handshake();
  };

  // iOS scrolls the whole page up for the keyboard, taking the page header with it: the floating arrow hides until it closes.
  // (Android pads the page instead, so its header stays put and these events do not exist there.)
  const [keyboardUp, setKeyboardUp] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'ios') return undefined;
    const show = Keyboard.addListener('keyboardWillShow', () => setKeyboardUp(true));
    const hide = Keyboard.addListener('keyboardWillHide', () => setKeyboardUp(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  // Android is edge-to-edge: the keyboard is drawn over the page instead of resizing it, which hid the page's input box. Pad the bottom by the overlap.
  const wrapRef = useRef(null);
  const [keyboardPad, setKeyboardPad] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const show = Keyboard.addListener('keyboardDidShow', (e) => {
      wrapRef.current?.measureInWindow((x, y, w, h) => setKeyboardPad(keyboardOverlap({ containerBottom: y + h, keyboardTop: e.endCoordinates.screenY })));
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardPad(0));
    return () => { show.remove(); hide.remove(); };
  }, []);

  const onShouldStart = (request) => {
    const action = classifyRequest(request.url, ASKFRANKIE_ORIGIN);
    if (action === 'stay') return true;
    if (action === 'external') WebBrowser.openBrowserAsync(request.url, { dismissButtonStyle: 'close' });
    else if (action === 'system') Linking.openURL(request.url).catch(() => {});
    return false;
  };

  return (
    <View style={[styles.container, oneHeader && { paddingTop: insets.top }]}>
      {oneHeader ? null : <BackHeader title="AskFrankie" navigation={navigation} hideAvatar />}
      <View ref={wrapRef} collapsable={false} style={[styles.webviewWrap, { paddingBottom: keyboardPad }]}>
        {!isConnected ? (
          <ErrorState message="You're offline -- connect and try again." onRetry={retry} />
        ) : error ? (
          <ErrorState message="Couldn't load AskFrankie." onRetry={retry} />
        ) : (
          <>
            <WebView
              key={reloadKey}
              ref={webRef}
              source={{ uri: ASKFRANKIE_URL }}
              style={styles.webview}
              applicationNameForUserAgent={APP_UA_NAME}
              onShouldStartLoadWithRequest={onShouldStart}
              onOpenWindow={(e) => { const u = e.nativeEvent.targetUrl; if (classifyRequest(u, ASKFRANKIE_ORIGIN) === 'external') WebBrowser.openBrowserAsync(u, { dismissButtonStyle: 'close' }); }}
              onMessage={onMessage}
              injectedJavaScript={HEADER_MERGE_SCRIPT}
              onNavigationStateChange={(s) => { canGoBackRef.current = s.canGoBack; }}
              onLoadEnd={() => setLoading(false)}
              onError={() => setError(true)}
              onHttpError={() => setError(true)}
              onContentProcessDidTerminate={() => webRef.current?.reload()}
              domStorageEnabled
              cacheEnabled
              sharedCookiesEnabled
              incognito={false}
              allowFileAccess={false}
              allowFileAccessFromFileURLs={false}
              allowUniversalAccessFromFileURLs={false}
              allowsBackForwardNavigationGestures
              pullToRefreshEnabled={false}
              bounces={false}
              textZoom={100}
              contentInsetAdjustmentBehavior="never"
              setSupportMultipleWindows
              mixedContentMode="never"
            />
            {loading ? <LoadingState message="Loading AskFrankie…" style={styles.loadingOverlay} /> : null}
            {oneHeader && !keyboardUp ? (
              <TouchableOpacity
                onPress={() => navigation.goBack()}
                style={styles.floatingBack}
                hitSlop={spacing.tight}
                accessibilityRole="button"
                accessibilityLabel="Back"
              >
                <ChevronLeft color={colors.inkPrimary} size={24} />
              </TouchableOpacity>
            ) : null}
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surfaceGround },
  webviewWrap: { flex: 1 },
  floatingBack: {
    position: 'absolute',
    left: spacing.xs,
    top: PAGE_HEADER_CENTER - BACK_SIZE / 2,
    width: BACK_SIZE,
    height: BACK_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  webview: { flex: 1, backgroundColor: colors.surfaceGround },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    marginTop: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceGround,
  },
});
