// The phone apps show the plain sky until the photos are shown there too.
import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

export type StillProps = {
  id: string;
  at: [number, number];
  name?: string;
  local?: string;
  lit?: number;
  base?: number;
  /** Keeps the name below this, 0..1 up the picture. */
  roof?: number;
  walk?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

export function Still({ style, children }: StillProps) {
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: '#12244A' }, style]}>
      <LinearGradient colors={['#4584C8', '#77ACDB', '#D9E7F0', '#122449']} locations={[0, 0.4, 0.68, 1]} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}
