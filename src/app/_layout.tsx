import { useFonts } from 'expo-font';
import { ErrorBoundaryProps, Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Platform, Pressable, Text, useColorScheme, View } from 'react-native';

import { Button, Col, Loading, Notice, Sheet, T, ToastProvider } from '@/components/ui';
import { initAnalytics, screen, setConsent, track } from '@/lib/analytics';
import { AuthProvider, useAuth } from '@/lib/auth';
import { startOfflineWorker } from '@/lib/offline';
import { getItem, setItem } from '@/lib/storage';
import { ThemeProvider, useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

/** Shown instead of a blank page if a screen fails to load or crashes. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const dark = useColorScheme() === 'dark';
  const network = /Loading module|ChunkLoadError|AsyncRequireError|dynamically imported|Failed to fetch|NetworkError/i.test(String(error?.message ?? error));
  useEffect(() => {
    track('app_error', { network, message: String(error?.message ?? error).slice(0, 200) });
  }, [error, network]);
  const ink = dark ? '#F2F4F8' : '#16243B';
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12, backgroundColor: dark ? '#0E1626' : '#FBF8F3' }}>
      <Text style={{ fontSize: 22, fontWeight: '600', color: ink, textAlign: 'center' }}>{network ? 'The connection dropped' : 'Something went wrong'}</Text>
      <Text style={{ fontSize: 15, lineHeight: 21, color: ink, opacity: 0.75, textAlign: 'center', maxWidth: 320 }}>
        {network ? 'Part of the app didn’t load. Reload to carry on.' : 'Sorry about that. Reload to carry on; your trips are saved.'}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Reload"
        onPress={() => {
          if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.reload();
          else retry();
        }}
        style={{ backgroundColor: '#2457C5', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 14 }}>
        <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '600' }}>Reload</Text>
      </Pressable>
    </View>
  );
}

export default function RootLayout() {
  const [loaded, fontError] = useFonts({
    Fraunces_400Regular: require('@expo-google-fonts/fraunces/400Regular/Fraunces_400Regular.ttf'),
    Fraunces_500Medium: require('@expo-google-fonts/fraunces/500Medium/Fraunces_500Medium.ttf'),
    Manrope_400Regular: require('@expo-google-fonts/manrope/400Regular/Manrope_400Regular.ttf'),
    Manrope_500Medium: require('@expo-google-fonts/manrope/500Medium/Manrope_500Medium.ttf'),
    Manrope_600SemiBold: require('@expo-google-fonts/manrope/600SemiBold/Manrope_600SemiBold.ttf'),
    Manrope_700Bold: require('@expo-google-fonts/manrope/700Bold/Manrope_700Bold.ttf'),
  });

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
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <Shell />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

function Shell() {
  const { c, dark } = useTheme();
  const { ready } = useAuth();

  // Keeps the browser chrome and page background in step with light or dark mode.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.body.style.backgroundColor = c.page;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', c.page);
  }, [c.page]);

  if (!ready) return <Loading label="Getting things ready…" />;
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

function ConsentGate() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    // consent.v1: true = record use, false = don't, missing = not asked yet.
    getItem<boolean | null>('consent.v1', null).then((ok) => {
      if (ok === true) setConsent(true);
      else if (ok === null) setOpen(true);
    });
  }, []);
  const decide = (on: boolean) => {
    setItem('consent.v1', on);
    setConsent(on);
    setOpen(false);
  };
  return (
    // Closing the sheet without choosing records nothing; it shows again next time.
    <Sheet visible={open} onClose={() => setOpen(false)} title="Welcome to the test">
      <Col gap={10}>
        <T v="body">This is an early version of the app, shared with a few friends. Plan a real trip, invite people, and tell us what feels off.</T>
        <Notice icon="shield">To improve it we record how the app is used: screens, taps, and screen recordings with anything you type hidden.</Notice>
        <Notice icon="sparkles" tone="ai">
          The AI runs on a free plan, so Google may use what you type to improve its products. Don&apos;t share private details like ID or bank numbers.
        </Notice>
        <T v="caption" c="textSecondary">
          Prices are estimates. You book on the partner&apos;s own site; this test never takes your money.
        </T>
        <Button label="Got it, let's plan" onPress={() => decide(true)} grow={false} />
        <Button label="Use it without recording" kind="ghost" onPress={() => decide(false)} grow={false} />
      </Col>
    </Sheet>
  );
}
