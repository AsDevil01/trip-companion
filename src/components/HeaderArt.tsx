import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useTheme } from '@/theme';

// Layered hills drawn in the trip's theme colours. A sun in light mode, a moon in dark mode.
export function HeaderArt({ theme, height = 110 }: { theme?: string | null; height?: number | `${number}%` }) {
  const { trip, dark } = useTheme();
  const t = trip(theme);
  return (
    <Svg width="100%" height={height} viewBox="0 0 360 100" preserveAspectRatio="none">
      <Rect width="360" height="100" fill={t.sky} />
      <Circle cx="282" cy="32" r="12" fill={dark ? '#E9E4C9' : '#F2D9B8'} />
      <Path d="M0 62 Q64 36 128 56 T256 48 T360 54 V100 H0Z" fill={t.far} />
      <Path d="M0 78 Q85 58 180 76 T360 70 V100 H0Z" fill={t.near} />
      <Path d="M0 90 Q95 78 190 88 T360 84 V100 H0Z" fill={t.accent} />
    </Svg>
  );
}
