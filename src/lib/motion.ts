import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/** True when the phone asks for less motion (Reduce Motion on iPhone, Remove animations on Android, the browser setting on the web). */
export function useReduceMotion(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => live && setOn(!!v))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => setOn(!!v));
    return () => {
      live = false;
      sub?.remove?.();
    };
  }, []);
  return on;
}

/**
 * Marks a view for the page's motion styles (see the "Motion system" in public/index.html), e.g. {...motionTag({ reveal: '' })}.
 * On the phone app this does nothing.
 */
export function motionTag(d: Record<string, string | number>): object {
  return Platform.OS === 'web' ? { dataSet: d } : {};
}

/** Web: smoothly scrolls the list that holds this element back to the top. Returns false where it can't. */
export function scrollToTop(el: unknown): boolean {
  if (typeof document === 'undefined' || !(el instanceof HTMLElement)) return false;
  const calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (let n = el.parentElement; n; n = n.parentElement) {
    const oy = getComputedStyle(n).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight) {
      n.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
      return true;
    }
  }
  return false;
}
