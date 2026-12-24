// The window's size on a phone, where the browser's address bar and the keyboard keep changing it.
import { useState } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

/**
 * Kept steady while the address bar slides away: that changes the height by a little, and anything sized from it would
 * jump under your thumb. A keyboard, or turning the phone, changes it by a lot.
 */
export function useSteadyWindow() {
  const { width, height } = useWindowDimensions();
  const [kept, setKept] = useState({ width, height });
  if (kept.width !== width || Math.abs(kept.height - height) > 180) setKept({ width, height });
  return kept;
}

/** A finger rather than a mouse, so typing brings up a keyboard that covers part of the page. */
export const isTouch = () => Platform.OS !== 'web' || (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches);

/**
 * True while the keyboard has pushed the page up (Android; see interactive-widget in public/index.html). An iPhone lays
 * its keyboard over the page instead, so there this stays false.
 */
export function useKeyboardUp() {
  const { width, height } = useWindowDimensions();
  const [tall, setTall] = useState({ width, height });
  if (tall.width !== width || height > tall.height) setTall({ width, height });
  if (Platform.OS !== 'web' || typeof document === 'undefined' || document.documentElement.dataset.bar === undefined) return false;
  return tall.width === width && tall.height - height > 180;
}
