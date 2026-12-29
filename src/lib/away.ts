// Sending someone to a booking site and noticing when they come back, so the app can ask how it went.
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';

export function useCameBack() {
  const out = useRef<string | null>(null);
  /** The site they just came back from, until it's been dealt with. */
  const [back, setBack] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      const here = () => out.current && setBack(out.current);
      here();
      const sub = AppState.addEventListener('change', (st) => st === 'active' && here());
      const seen = () => document.visibilityState === 'visible' && here();
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', seen);
      return () => {
        sub.remove();
        if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', seen);
      };
    }, []),
  );
  const go = useCallback((name: string, url: string) => {
    out.current = name;
    Linking.openURL(url);
  }, []);
  const done = useCallback(() => {
    out.current = null;
    setBack(null);
  }, []);
  return { back, go, done, ask: setBack };
}
