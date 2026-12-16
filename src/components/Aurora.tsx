// Native app: a still soft wash behind the Home header (the web build animates it, see Aurora.web.tsx).
import { View } from 'react-native';

export function Aurora({ height, dark }: { height: number; dark: boolean; bg: string }) {
  return <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height, backgroundColor: dark ? 'rgba(44,79,158,0.18)' : 'rgba(188,208,255,0.25)' }} />;
}
