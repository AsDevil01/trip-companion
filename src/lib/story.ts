// A trip day in the order it happens, with the sun coming up and going down between the stops.
import { skyTone, sunTimes, type Place, type Tone } from './daylight';
import { addDays } from './format';
import type { Ride } from './journey';
import { itemMinutes } from './today';
import type { PlanItem } from './types';

export type Beat = { id: string; /** Minutes after midnight of the day being shown; the evening before is below zero. */ at: number; tone: Tone } & (
  | { k: 'stop'; it: PlanItem; i: number }
  | { k: 'leave'; ride: Ride }
  | { k: 'home'; ride: Ride }
  | { k: 'rise' }
  | { k: 'set' }
);

const WORDS: [RegExp, number][] = [
  [/early|dawn|sunrise/i, 390],
  [/morning|breakfast/i, 540],
  [/noon|midday|lunch/i, 765],
  [/after/i, 870],
  [/sunset/i, 1065],
  [/evening/i, 1050],
  [/night|dinner|late/i, 1230],
];

const DAY = 1440;
const daysApart = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** When each stop starts. Stops without a clock time ("Evening") go by the word, and never before the one above them. */
export function startsOf(items: PlanItem[]): number[] {
  let last = -1;
  return items.map((it) => {
    let m = itemMinutes(it.time) ?? WORDS.find(([re]) => re.test(it.time ?? ''))?.[1] ?? (last < 0 ? 540 : last + 75);
    // Past midnight, after an evening: still the same outing.
    if (last >= 18 * 60 && m < 5 * 60) m += DAY;
    if (m < last) m = last;
    last = m;
    return m;
  });
}

/** The day's stops, the ride there or home when it belongs to this day, and the sunrise and sunset that fall between them. */
export function storyOf(o: { date: string; items: PlanItem[]; place: Place; dark: boolean; leave?: Ride | null; home?: Ride | null }): Beat[] {
  const { date, items, place, dark } = o;
  const tone = (at: number) => skyTone(place, date, at, dark);
  const beats: Beat[] = [];
  if (o.leave) {
    const at = daysApart(date, o.leave.date) * DAY + (o.leave.at ?? 21 * 60);
    beats.push({ id: 'leave', k: 'leave', ride: o.leave, at, tone: tone(at) });
  }
  startsOf(items).forEach((at, i) => beats.push({ id: `s${i}`, k: 'stop', it: items[i], i, at, tone: tone(at) }));
  if (o.home) {
    const at = daysApart(date, o.home.inDate) * DAY + (o.home.inAt ?? 6 * 60);
    beats.push({ id: 'home', k: 'home', ride: o.home, at, tone: tone(at) });
  }
  if (!beats.length) return [];

  const first = beats[0].at;
  // A day that ends in the afternoon still ends with its sunset, when that is near.
  const end = beats[beats.length - 1].at;
  const suns: Beat[] = [];
  for (let d = Math.floor(first / DAY); d <= Math.floor(end / DAY); d++) {
    const { rise, set } = sunTimes(place, addDays(date, d));
    if (rise != null && rise + d * DAY > first && rise + d * DAY < end) suns.push({ id: `rise${d}`, k: 'rise', at: rise + d * DAY, tone: tone(rise + d * DAY + 30) });
    if (set != null && set + d * DAY > first && set + d * DAY - end < 150) suns.push({ id: `set${d}`, k: 'set', at: set + d * DAY, tone: tone(set + d * DAY - 20) });
  }
  // The sort keeps stops in their own order; the sun slips in between.
  const out: Beat[] = [];
  for (const b of beats) {
    while (suns.length && suns[0].at <= b.at) out.push(suns.shift()!);
    out.push(b);
  }
  return [...out, ...suns];
}
