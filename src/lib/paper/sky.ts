// The colours a screen needs to sit next to a paper picture: the ground it stands on, and words over its sky.
import { cloudy, css, groundColour, lightAt } from './light';

export type Sky = {
  /** The dark ground at the foot of the picture. */
  ground: string;
  /** Words over the sky. */
  ink: string;
  /** True when the words are light. */
  dark: boolean;
  /** The very top of the sky. */
  top: string;
};

/** `grey` is how much cloud there is, 0..1 (see weather.ts). */
export function skyAt(at: [number, number], when = new Date(), grey = 0): Sky {
  const l = cloudy(lightAt(when, at[0], at[1]), grey);
  return { ground: css(groundColour(l)), ink: css(l.text), dark: l.dark, top: css(l.top) };
}
