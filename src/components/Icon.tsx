import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/theme';

import { ICONS, IconName } from './icons';

export type { IconName };

export function Icon({ name, size = 18, color, strokeWidth = 2, fill = 'none' }: { name: IconName; size?: number; color?: string; strokeWidth?: number; fill?: string }) {
  const { c } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {ICONS[name].map((d, i) => (
        <Path key={i} d={d} stroke={color ?? c.text} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" fill={fill} />
      ))}
    </Svg>
  );
}
