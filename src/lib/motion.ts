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
