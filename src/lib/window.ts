// The window's size, kept steady while a phone's address bar slides away: that changes its height by a little, and
// anything sized from it would jump under your thumb. A keyboard, or turning the phone, changes it by a lot.
import { useState } from 'react';
import { useWindowDimensions } from 'react-native';

export function useSteadyWindow() {
  const { width, height } = useWindowDimensions();
  const [kept, setKept] = useState({ width, height });
  if (kept.width !== width || Math.abs(kept.height - height) > 180) setKept({ width, height });
  return kept;
}
