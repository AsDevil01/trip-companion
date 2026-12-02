import { useFonts } from 'expo-font';
import { Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { Button, Col, Loading, Notice, Sheet, T, ToastProvider } from '@/components/ui';
import { initAnalytics, screen, setConsent } from '@/lib/analytics';
import { AuthProvider, useAuth } from '@/lib/auth';
import { getItem, setItem } from '@/lib/storage';
import { ThemeProvider, useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [loaded, fontError] = useFonts({
    Fraunces_400Regular: require('@expo-google-fonts/fraunces/400Regular/Fraunces_400Regular.ttf'),
    Manrope_400Regular: require('@expo-google-fonts/manrope/400Regular/Manrope_400Regular.ttf'),
    Manrope_500Medium: require('@expo-google-fonts/manrope/500Medium/Manrope_500Medium.ttf'),
    Manrope_600SemiBold: require('@expo-google-fonts/manrope/600SemiBold/Manrope_600SemiBold.ttf'),
  });

  useEffect(() => {
    initAnalytics();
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
    getItem<boolean>('consent.v1', false).then((ok) => {
      if (ok) setConsent(true);
      else setOpen(true);
    });
  }, []);
  const accept = () => {
    setItem('consent.v1', true);
    setConsent(true);
    setOpen(false);
  };
  return (
    <Sheet visible={open} onClose={accept} title="Welcome to the test">
      <Col gap={10}>
        <T v="body">This is an early version of the app, shared with a few friends. Plan a real trip, invite people, and tell us what feels off.</T>
        <Notice icon="shield">To improve it we record how the app is used: screens, taps, and screen recordings with anything you type hidden.</Notice>
        <Notice icon="sparkles" tone="ai">
          The AI runs on a free plan, so Google may use what you type to improve its products. Don&apos;t share private details like ID or bank numbers.
        </Notice>
        <T v="caption" c="textSecondary">
          Prices are estimates. You book and pay on the partner&apos;s site; we never take payments.
        </T>
        <Button label="Got it, let's plan" onPress={accept} grow={false} />
      </Col>
    </Sheet>
  );
}
