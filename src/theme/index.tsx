import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';

import { getItem, setItem } from '@/lib/storage';

import { Colors, isThemeName, palette, TRIP_THEMES, TripThemeName } from './tokens';

export type Mode = 'system' | 'light' | 'dark';

type ThemeCtx = {
  c: Colors;
  dark: boolean;
  mode: Mode;
  setMode: (m: Mode) => void;
  tripThemes: boolean;
  setTripThemes: (on: boolean) => void;
  trip: (name?: string | null) => { accent: string; wall: string; sky: string; far: string; near: string };
};

const Ctx = createContext<ThemeCtx | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<Mode>('system');
  const [tripThemes, setTripThemesState] = useState(true);

  useEffect(() => {
    getItem<Mode>('appearance.mode', 'system').then(setModeState);
    getItem<boolean>('appearance.tripThemes', true).then(setTripThemesState);
  }, []);

  const dark = mode === 'dark' || (mode === 'system' && system === 'dark');
  // Lets the browser draw its own scrollbars and form controls to match.
  useEffect(() => {
    if (typeof document !== 'undefined') document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  }, [dark]);

  const value = useMemo<ThemeCtx>(() => {
    const c = (dark ? palette.dark : palette.light) as Colors;
    return {
      c,
      dark,
      mode,
      setMode: (m) => {
        setModeState(m);
        setItem('appearance.mode', m);
      },
      tripThemes,
      setTripThemes: (on) => {
        setTripThemesState(on);
        setItem('appearance.tripThemes', on);
      },
      trip: (name) => {
        const key: TripThemeName = tripThemes && isThemeName(name) ? name : 'plain';
        return TRIP_THEMES[key][dark ? 'dark' : 'light'];
      },
    };
  }, [dark, mode, tripThemes]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTheme must be used inside ThemeProvider');
  return v;
}
