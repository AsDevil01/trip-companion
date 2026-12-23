import { FontDisplay } from 'expo-font';

// On the web: Anek Latin (Ek Type, SIL Open Font License) cut down to the letters, punctuation and ₹ the app uses.
// About 62 KB for all five. Anything outside that set (other scripts, emoji) falls back to the phone's own font.
// They live in public/fonts so public/index.html can start fetching them before the app's code arrives; a changed
// font needs a new number in its name (here and there), because browsers keep these files.
const at = (name: string) => ({ uri: `/fonts/${name}.1.woff2`, display: FontDisplay.SWAP });

export const FONTS = {
  Anek_400: at('anek-400'),
  Anek_500: at('anek-500'),
  Anek_600: at('anek-600'),
  Anek_700: at('anek-700'),
  AnekTight_800: at('anek-tight-800'),
};
