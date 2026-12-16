// On phones (the native app) the globe is a 3D icon for now; the web build uses Globe.web.tsx.
import { View } from 'react-native';

import { Icon3D } from '@/components/Icon3D';

export type GlobePoint = { at: [number, number]; id?: string };

type Props = {
  size: number;
  home?: [number, number] | null;
  places?: GlobePoint[];
  focus?: [number, number] | null;
  arcs?: boolean;
  dark?: boolean;
  spin?: boolean;
};

export function Globe({ size }: Props) {
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Icon3D name="globe" size={size * 0.6} float />
    </View>
  );
}
