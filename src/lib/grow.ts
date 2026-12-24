import { type RefObject, useLayoutEffect } from 'react';
import { Platform } from 'react-native';

const fit = (el: HTMLTextAreaElement | null, max: number) => {
  if (!el?.style) return;
  el.style.height = 'auto';
  el.style.height = `${Math.min(el.scrollHeight, max)}px`;
};

/** A text box as tall as what's written in it, up to a limit. */
export function useGrow(box: RefObject<unknown>, text: string, max: number) {
  useLayoutEffect(() => {
    if (Platform.OS === 'web') fit(box.current as HTMLTextAreaElement | null, max);
  }, [box, text, max]);
}
