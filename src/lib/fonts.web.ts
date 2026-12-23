/* eslint-disable @typescript-eslint/no-require-imports */
import { FontDisplay } from 'expo-font';

// On the web: Anek Latin (Ek Type, SIL Open Font License) cut down to the letters, punctuation and ₹ the app uses.
// About 62 KB for all five. Anything outside that set (other scripts, emoji) falls back to the phone's own font.
export const FONTS = {
  Anek_400: { uri: require('../../assets/fonts/Anek_400.woff2'), display: FontDisplay.SWAP },
  Anek_500: { uri: require('../../assets/fonts/Anek_500.woff2'), display: FontDisplay.SWAP },
  Anek_600: { uri: require('../../assets/fonts/Anek_600.woff2'), display: FontDisplay.SWAP },
  Anek_700: { uri: require('../../assets/fonts/Anek_700.woff2'), display: FontDisplay.SWAP },
  AnekTight_800: { uri: require('../../assets/fonts/AnekTight_800.woff2'), display: FontDisplay.SWAP },
};
