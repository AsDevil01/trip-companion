/* eslint-disable @typescript-eslint/no-require-imports */
import { FontDisplay } from 'expo-font';

// On the web: the same fonts cut down to Latin letters, punctuation, arrows and ₹, as woff2.
// About 93 KB for all six instead of about 540 KB, so the first screen shows sooner on 4G.
// Anything outside that set (other scripts, emoji) falls back to the phone's own font.
export const FONTS = {
  Fraunces_400Regular: { uri: require('../../assets/fonts/Fraunces_400Regular.woff2'), display: FontDisplay.SWAP },
  Fraunces_500Medium: { uri: require('../../assets/fonts/Fraunces_500Medium.woff2'), display: FontDisplay.SWAP },
  Manrope_400Regular: { uri: require('../../assets/fonts/Manrope_400Regular.woff2'), display: FontDisplay.SWAP },
  Manrope_500Medium: { uri: require('../../assets/fonts/Manrope_500Medium.woff2'), display: FontDisplay.SWAP },
  Manrope_600SemiBold: { uri: require('../../assets/fonts/Manrope_600SemiBold.woff2'), display: FontDisplay.SWAP },
  Manrope_700Bold: { uri: require('../../assets/fonts/Manrope_700Bold.woff2'), display: FontDisplay.SWAP },
};
