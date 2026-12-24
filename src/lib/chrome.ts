// The colour of the browser's own bar (and the phone's status bar when the app is on the home screen).
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

let base = '';
let over: { colour: string }[] = [];

function paint() {
  if (typeof document === 'undefined') return;
  const colour = over.at(-1)?.colour ?? base;
  if (!colour) return;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colour);
  // For a page that scrolls under the phone's clock (components/ui.tsx, UnderClock).
  document.documentElement.style.setProperty('--bar', colour);
}

/** The colour for screens that don't ask for one. */
export function setBaseChrome(colour: string) {
  base = colour;
  paint();
}

/** While this screen is in front, the bar takes this colour: the sky at the top of its picture. */
export function useChrome(colour: string | null) {
  useFocusEffect(
    useCallback(() => {
      if (!colour) return;
      const mine = { colour };
      over.push(mine);
      paint();
      return () => {
        over = over.filter((o) => o !== mine);
        paint();
      };
    }, [colour]),
  );
}
