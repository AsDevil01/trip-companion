// The phone apps show the sky for the hour with the place's name in it until the photos are shown there too.
import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode } from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

export type WorldProps = {
  /** Which picture (see lib/world/match). */
  id: string;
  /** The place, as written. */
  place: string;
  /** Lettering in the sky. Leave out for no words. */
  name?: string;
  local?: string;
  at: [number, number];
  height: number;
  /** Share of the lights that are on after dark, 0..1. */
  lit?: number;
  /** 0..1 puts the picture up piece by piece; null shows all of it. */
  build?: number | null;
  /** Where the name's baseline sits, 0..1 up the picture. */
  base?: number;
  /** Keeps the name below this, 0..1 up the picture, when buttons sit over the sky. */
  roof?: number;
  /** Buttons lying over the sky, in pixels: from the left (below 0: from the right), from the top, width, height. The moon keeps clear of them. */
  over?: [number, number, number, number][];
  /** The moment to show; now by default. */
  when?: Date;
  /** Called when someone swipes the picture sideways: 1 is onwards, -1 is back. */
  onTurn?: (step: 1 | -1) => void;
  /** Read out to people who can't see it; what the photo shows, by default. */
  label?: string;
  /** Say on the picture what it shows, because it isn't of this very place. */
  note?: boolean;
  /** Pictures likely to be asked for next: their photos are fetched once this one is up. */
  next?: string[];
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

export function World({ name, place, height, style, children, label }: WorldProps) {
  return (
    <View accessibilityLabel={label ?? place} style={[{ height, overflow: 'hidden', backgroundColor: '#12244A' }, style]}>
      <LinearGradient colors={['#4584C8', '#77ACDB', '#D9E7F0', '#122449']} locations={[0, 0.4, 0.68, 1]} style={StyleSheet.absoluteFill} />
      {name ? <Text style={{ position: 'absolute', left: 20, right: 20, top: height * 0.18, fontFamily: 'AnekTight_800', fontSize: 72, lineHeight: 72, color: '#0F1B2E' }}>{name}</Text> : null}
      {children}
    </View>
  );
}
