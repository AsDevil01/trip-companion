// The colours a screen needs to sit next to a paper picture: the ground it stands on, and words over its sky.
import { css, groundColour, lightAt } from './light';

export type Sky = {
  /** The dark ground at the foot of the picture. */
  ground: string;
  /** Words over the sky. */
  ink: string;
  /** True when the words are light. */
  dark: boolean;
};

export function skyAt(at: [number, number], when = new Date()): Sky {
  const l = lightAt(when, at[0], at[1]);
  return { ground: css(groundColour(l)), ink: css(l.text), dark: l.dark };
}
