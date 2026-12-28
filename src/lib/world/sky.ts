// The colours a screen needs to sit next to a picture: the ground it runs into, and words over its sky.
import { apart, behind, bright, cloudy, css, INK, lightAt, PALE } from './light';

export type Sky = {
  /** The dark ground at the foot of the picture. */
  ground: string;
  /** Small words high up in the sky. */
  ink: string;
  /** True when those are light. */
  dark: boolean;
  /** The very top of the sky. */
  top: string;
};

/** `grey` is how much cloud there is, 0..1 (see weather.ts). */
export function skyAt(at: [number, number], when = new Date(), grey = 0): Sky {
  const l = cloudy(lightAt(when, at[0], at[1]), grey);
  const back = behind(l, [0.4, 0.9, 0.97], grey);
  // The same as the name below it, unless the other is plainly easier to read.
  const dark = apart(bright(PALE), back) * (l.dark ? 1.25 : 1) > apart(bright(INK), back);
  return { ground: css(l.ground), ink: css(dark ? PALE : INK), dark, top: css(l.top) };
}
