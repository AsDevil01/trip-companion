// The first thing anyone sees while the app gets ready: a night sky, a rising sun, the sea, and the name.
// It matches the splash in public/index.html, so the hand-over from the page to the app doesn't flash.
import { LinearGradient } from 'expo-linear-gradient';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

export const SPLASH = { ink: '#0F1B2E', sun: '#F4C77B', glow: '#E8935A', w1: '#2E4E78', w2: '#2A5FCC', w3: '#8EC5C2' };

/** On the web, tells the page's own splash (public/index.html) to fade: the app has drawn its first screen. */
export function splashDone() {
  if (Platform.OS === 'web' && typeof document !== 'undefined') document.body.classList.add('tc-ready');
}

export function Splash() {
  const web = Platform.OS === 'web';
  // On the web the page's own splash is already showing (same picture, drawn before the code arrived): keep it.
  if (web && typeof document !== 'undefined' && document.getElementById('tc-splash')) return <View style={{ flex: 1 }} />;
  return (
    <View accessibilityLabel="Trip Companion is opening" style={{ flex: 1, backgroundColor: SPLASH.ink, overflow: 'hidden' }}>
      <LinearGradient colors={['#0F1B2E', '#1D2A4A', '#6B3F4E', '#E8935A']} locations={[0, 0.45, 0.72, 1]} style={StyleSheet.absoluteFill} />
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: '30%', alignItems: 'center' }}>
        <View
          style={[
            { width: 132, height: 132, borderRadius: 66, backgroundColor: SPLASH.sun },
            web ? ({ boxShadow: '0 0 80px 30px rgba(244,199,123,0.45)', animation: 'tc-sunrise 1.6s cubic-bezier(.16,1,.3,1) both' } as object) : null,
          ]}
        />
      </View>
      <Svg width="100%" height="38%" viewBox="0 0 400 240" preserveAspectRatio="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
        <Path d="M0 40 C 90 0, 190 10, 260 40 S 360 70, 400 30 L400 240 L0 240 Z" fill={SPLASH.w1} />
        <Path d="M0 95 C 110 60, 210 70, 290 100 S 370 120, 400 90 L400 240 L0 240 Z" fill={SPLASH.w2} />
        <Path d="M0 160 C 100 130, 220 140, 300 165 S 380 180, 400 150 L400 240 L0 240 Z" fill={SPLASH.w3} />
      </Svg>
      <View style={{ position: 'absolute', top: '22%', left: 24, right: 24, alignItems: 'center', gap: 8 }}>
        <Text style={{ fontFamily: 'Fraunces_500Medium', fontSize: 38, lineHeight: 44, color: '#FFFFFF', letterSpacing: -0.8, textAlign: 'center' }}>Trip Companion</Text>
        <Text style={{ fontFamily: 'Manrope_500Medium', fontSize: 15, lineHeight: 21, color: 'rgba(255,255,255,0.78)', textAlign: 'center' }}>Trips with friends, planned in a minute</Text>
      </View>
    </View>
  );
}
