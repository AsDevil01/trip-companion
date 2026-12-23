// The phone apps show the trip's hills until paper pictures are drawn there too.
import { ReactNode } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';

import type { Mode } from '@/lib/paper/kit';

import { HeaderArt } from './HeaderArt';

export type PaperStillProps = {
  id: string;
  place: string;
  at: [number, number];
  name?: string;
  local?: string;
  people?: number;
  mode?: Mode | null;
  lit?: number;
  base?: number;
  /** Keeps the name below this, 0..1 up the picture. */
  roof?: number;
  walk?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

export function PaperStill({ style, children }: PaperStillProps) {
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: '#12244A' }, style]}>
      <HeaderArt height="100%" />
      {children}
    </View>
  );
}
