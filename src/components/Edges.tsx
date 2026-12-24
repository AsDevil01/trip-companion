// How far the phone's own furniture (a notch, the gesture bar) reaches into the screen.
// The router's web build reports none on any phone, so on the web this measures the real ones and passes them on.
import { type ReactNode, useState } from 'react';
import { Platform } from 'react-native';
import { type Metrics, SafeAreaProvider } from 'react-native-safe-area-context';

const web = Platform.OS === 'web';

/** What they are at this moment, so the first screen is already drawn with them. */
function now(): Metrics | undefined {
  if (!web || typeof document === 'undefined') return undefined;
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
  document.body.appendChild(probe);
  const s = getComputedStyle(probe);
  const px = (v: string) => parseInt(v, 10) || 0;
  const insets = { top: px(s.paddingTop), right: px(s.paddingRight), bottom: px(s.paddingBottom), left: px(s.paddingLeft) };
  probe.remove();
  return { insets, frame: { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight } };
}

export function Edges({ children }: { children: ReactNode }) {
  const [first] = useState(now);
  return web ? <SafeAreaProvider initialMetrics={first}>{children}</SafeAreaProvider> : <>{children}</>;
}
