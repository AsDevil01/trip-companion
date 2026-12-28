// The first thing anyone sees in the phone apps while they get ready: Home's sky before its photo stands up, and the name.
// On the web the page draws the same thing itself (public/index.html), before this code arrives.
import { LinearGradient } from 'expo-linear-gradient';
import { Platform, StyleSheet, Text, View } from 'react-native';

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
        <LinearGradient colors={['#4584C8', '#77ACDB', '#D9E7F0']} locations={[0, 0.46, 0.78]} style={StyleSheet.absoluteFill} />
        <LinearGradient colors={['rgba(18,36,73,0)', 'rgba(18,36,73,0.3)', 'rgba(18,36,73,0.86)', '#122449']} locations={[0, 0.4, 0.82, 0.97]} style={{ position: 'absolute', left: 0, right: 0, bottom: -1, height: '27%' }} />
        <Text style={{ position: 'absolute', left: 18, right: 18, bottom: '50%', fontFamily: 'AnekTight_800', fontSize: 76, lineHeight: 70, color: '#0F1B2E' }}>{'Trip\nCompanion'}</Text>
      </View>
      <View style={{ height: 326, paddingHorizontal: 20, paddingTop: 22 }}>
        <Text style={{ fontFamily: 'Anek_400', fontSize: 16, lineHeight: 22, color: '#E6ECF7' }}>Trips with friends, planned in a minute.</Text>
      </View>
    </View>
  );
}
