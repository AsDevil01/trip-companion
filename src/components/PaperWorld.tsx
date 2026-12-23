// The phone apps show a plain sky with the place's name until the paper world is drawn there too.
import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode } from 'react';
import { StyleProp, Text, View, ViewStyle } from 'react-native';

import type { Mode } from '@/lib/paper/kit';

import { HeaderArt } from './HeaderArt';

export type PaperWorldProps = {
  /** Which picture (see lib/paper/match). */
  id: string;
  /** The place, as written: shapes the hills of places without a picture of their own. */
  place: string;
  /** Lettering in the sky. Leave out for no words. */
  name?: string;
  local?: string;
  at: [number, number];
  height: number;
  people?: number;
  mode?: Mode | null;
  /** Share of the lamps that are lit after dark, 0..1. */
  lit?: number;
  /** 0..1 puts the picture up piece by piece; null shows all of it. */
  build?: number | null;
  /** Where the name's baseline sits, 0..1 up the picture. */
  base?: number;
  /** Keeps the name below this, 0..1 up the picture, when buttons sit over the sky. */
  roof?: number;
  rain?: number;
  /** The moment to show; now by default. */
  when?: Date;
  /** Called when someone swipes the picture sideways: 1 is onwards, -1 is back. */
  onTurn?: (step: 1 | -1) => void;
  label?: string;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

export function PaperWorld({ name, height, style, children, label }: PaperWorldProps) {
  return (
    <View accessibilityLabel={label} style={[{ height, overflow: 'hidden', backgroundColor: '#12244A' }, style]}>
      <LinearGradient colors={['#3A8FD4', '#8FCAEA', '#FBF1D8']} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: height * 0.4 }}>
        <HeaderArt height="100%" />
      </View>
      {name ? <Text style={{ position: 'absolute', left: 20, right: 20, top: height * 0.18, fontFamily: 'AnekTight_800', fontSize: 72, lineHeight: 72, color: '#0F1B2E' }}>{name}</Text> : null}
      {children}
    </View>
  );
}
