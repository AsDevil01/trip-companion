// The first thing anyone sees in the phone apps while they get ready: Home's sky before its paper stands up, and the name.
// On the web the page draws the same thing itself (public/index.html), before this code arrives.
import { LinearGradient } from 'expo-linear-gradient';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

/** On the web, tells the page's own splash (public/index.html) to fade: the app has drawn its first screen. */
export function splashDone() {
  if (Platform.OS === 'web' && typeof document !== 'undefined') document.body.classList.add('tc-ready');
}

export function Splash() {
  // On the web the page's own splash is already showing: keep it.
  if (Platform.OS === 'web' && typeof document !== 'undefined' && document.getElementById('tc-splash')) return <View style={{ flex: 1 }} />;
  return (
    <View accessibilityLabel="Trip Companion is opening" style={{ flex: 1, backgroundColor: '#122449' }}>
      <View style={{ flex: 1, overflow: 'hidden' }}>
        <LinearGradient colors={['#2F8AD6', '#7FC3EC', '#FBF1D8']} locations={[0, 0.46, 0.78]} style={StyleSheet.absoluteFill} />
        <Text style={{ position: 'absolute', left: 18, right: 18, bottom: '50%', fontFamily: 'AnekTight_800', fontSize: 76, lineHeight: 70, color: '#0F1B2E' }}>{'Trip\nCompanion'}</Text>
        <Svg width="100%" height="34%" viewBox="0 0 400 150" preserveAspectRatio="none" style={{ position: 'absolute', left: 0, bottom: -1 }}>
          <Path fill="#A7A898" d="M0 92C26 78 44 40 66 34c18-5 30 26 48 28 22 2 34-52 62-58 26-5 42 58 66 60 18 2 28-24 48-26 26-3 38 40 60 42 20 2 34-14 50-16v86H0z" />
        </Svg>
        <Svg width="100%" height="21%" viewBox="0 0 400 100" preserveAspectRatio="none" style={{ position: 'absolute', left: 0, bottom: -1 }}>
          <Path fill="#5D687E" d="M0 40c30-16 62-30 96-24 38 7 58 34 96 34 40 0 60-36 104-38 40-2 70 22 104 20v68H0z" />
        </Svg>
      </View>
      <View style={{ height: 326, paddingHorizontal: 20, paddingTop: 22 }}>
        <Text style={{ fontFamily: 'Anek_400', fontSize: 16, lineHeight: 22, color: '#E6ECF7' }}>Trips with friends, planned in a minute.</Text>
      </View>
    </View>
  );
}
