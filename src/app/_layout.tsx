import { useFonts } from 'expo-font';
import { FONTS } from '@/lib/fonts';
import { Splash, splashDone } from '@/components/Splash';
import { ErrorBoundaryProps, Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Platform, Pressable, Text, useColorScheme, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Edges } from '@/components/Edges';
import { Button, T, ToastProvider } from '@/components/ui';
import { initAnalytics, screen, setConsent, track } from '@/lib/analytics';
import { AuthProvider, useAuth } from '@/lib/auth';
import { setBaseChrome } from '@/lib/chrome';
import { motionTag } from '@/lib/motion';
import { startOfflineWorker } from '@/lib/offline';
import { loadWorld } from '@/lib/world/load';
import { installTransitions } from '@/lib/transitions';
import { getItem, setItem } from '@/lib/storage';
import { ThemeProvider, useTheme } from '@/theme';

installTransitions();
// The first screens open with a picture of a place: fetch what draws it while the rest gets ready.
if (Platform.OS === 'web' && typeof window !== 'undefined') void loadWorld().catch(() => {});

SplashScreen.preventAutoHideAsync().catch(() => {});

/** Shown instead of a blank page if a screen fails to load or crashes. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const dark = useColorScheme() === 'dark';
  const network = /Loading module|ChunkLoadError|AsyncRequireError|dynamically imported|Failed to fetch|NetworkError/i.test(String(error?.message ?? error));
  useEffect(() => {
    splashDone();
    track('app_error', { network, message: String(error?.message ?? error).slice(0, 200) });
  }, [error, network]);
  const ink = dark ? '#EEF2F8' : '#0F1B2E';
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12, backgroundColor: dark ? '#0A1228' : '#F1F4F3' }}>
      <Text style={{ fontFamily: 'AnekTight_800', fontSize: 30, lineHeight: 34, color: ink, textAlign: 'center' }}>{network ? 'The connection dropped' : 'Something went wrong'}</Text>
      <Text style={{ fontFamily: 'Anek_400', fontSize: 16, lineHeight: 22, color: ink, opacity: 0.8, textAlign: 'center', maxWidth: 320 }}>
        {network ? 'Part of the app didn’t load. Reload to carry on.' : 'Sorry about that. Reload to carry on; your trips are saved.'}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Reload"
        onPress={() => {
          if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.reload();
          else retry();
        }}
        style={{ backgroundColor: '#1F5CC2', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10 }}>
        <Text style={{ fontFamily: 'Anek_700', color: '#FFFFFF', fontSize: 16 }}>Reload</Text>
      </Pressable>
    </View>
  );
}

export default function RootLayout() {
  const [loaded, fontError] = useFonts(FONTS);

  useEffect(() => {
    initAnalytics();
    // Keep the app's files on the device so it opens without signal.
    startOfflineWorker();
  }, []);

  // If a font is slow or fails (bad network, a busy server), show the app anyway with the system font.
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 3500);
    return () => clearTimeout(t);
  }, []);
  const show = loaded || !!fontError || waited;

  useEffect(() => {
    if (show) SplashScreen.hideAsync().catch(() => {});
  }, [show]);

  if (!show) return null;
  return (
    <Edges>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <Shell />
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </Edges>
  );
}

function Shell() {
  const { c, dark } = useTheme();
  const { ready } = useAuth();

  // Keeps the browser chrome and page background in step with light or dark mode.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.body.style.backgroundColor = c.page;
    setBaseChrome(c.page);
  }, [c.page]);

  useEffect(() => {
    if (ready) splashDone();
  }, [ready]);

  if (!ready) return <Splash />;
  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.page }, animation: 'slide_from_right' }} />
      <ScreenTracker />
      <ConsentGate />
    </>
  );
}

function ScreenTracker() {
  const path = usePathname();
  useEffect(() => {
    const clean = path.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, ':id').replace(/\/join\/[^/]+/, '/join/:token');
    screen(clean);
  }, [path]);
  return null;
}

/**
 * Asked once, on a slip at the foot of the first screen, so the first look stays clear and nothing has to be closed first.
 * Going on without answering records nothing, and it is asked again next time.
 */
function ConsentGate() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const path = usePathname();
  const [need, setNeed] = useState(false);
  const [askedOn, setAskedOn] = useState<string | null>(null);
  useEffect(() => {
    // consent.v1: true = record use, false = don't, missing = not asked yet.
    let live = true;
    getItem<boolean | null>('consent.v1', null).then((ok) => {
      if (!live) return;
      setConsent(ok === true);
      if (ok === null) setNeed(true);
    });
    return () => {
      live = false;
    };
  }, []);
  // Never over an invite or the private questions after it: those screens ask something themselves. It waits for the next
  // one, for a clear first look, and for anyone who is in the middle of typing.
  const busy = path.startsWith('/join/') || path.endsWith('/answers');
  useEffect(() => {
    if (!need || askedOn !== null || busy) return;
    const t = setInterval(() => {
      const typing = typeof document !== 'undefined' && /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '');
      if (!typing) setAskedOn(path);
    }, 1200);
    return () => clearInterval(t);
  }, [need, askedOn, path, busy]);
  const decide = (on: boolean) => {
    setItem('consent.v1', on);
    setConsent(on);
    setNeed(false);
  };
  if (!need || askedOn !== path) return null;
  const wide = width >= 760;
  return (
    <View
      role="dialog"
      aria-label="Welcome"
      {...motionTag({ slip: '' })}
      style={[
        { position: 'absolute', bottom: (wide ? 20 : 8) + insets.bottom, left: wide ? 20 : 8, right: wide ? undefined : 8, width: wide ? 420 : undefined, zIndex: 40, backgroundColor: c.card, borderRadius: 12, padding: 16, gap: 12 },
        { boxShadow: '0 1px 0 rgba(3, 8, 22, 0.35), 0 10px 30px -6px rgba(3, 8, 22, 0.55)' } as ViewStyle,
      ]}>
      <View style={{ gap: 3 }}>
        <T v="title">Welcome</T>
        <T v="caption" c="textSecondary" style={{ lineHeight: 19 }}>
          To improve the app we record screens and taps, with anything you type hidden. The AI is on a free plan, so Google may use what you type: keep ID and bank numbers out of it.
        </T>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Button label="Got it, let's plan" small grow={false} onPress={() => decide(true)} />
        <Button label="Use it without recording" small grow={false} kind="secondary" onPress={() => decide(false)} />
      </View>
    </View>
  );
}
