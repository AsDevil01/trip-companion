// The light of a trip day. Worked out from where the place is and the date: how high the sun stands at each stop, what
// colour that makes the sky, and when it comes up and goes down.
import { hex, mixC, sunAt } from './world/light';
import { zoneOf } from './world/names';

export type Tone = {
  bg: string;
  /** Words on it, and quieter words. */
  ink: string;
  sub: string;
  /** Hairlines and small surfaces on it. */
  line: string;
  chip: string;
  dark: boolean;
  /** Stars are out. */
  night: boolean;
  /** The sun is up. */
  up: boolean;
};

const toHex = (c: [number, number, number]) => `#${c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('')}`;
export const blend = (a: string, b: string, t = 0.5) => toHex(mixC(hex(a), hex(b), t));

// Height of the sun in degrees, then the colour of the sky with it coming up, and with it going down.
type Stop = [number, string, string];
const DAY: Stop[] = [
  [-14, '#0C1634', '#0C1634'],
  [-8, '#1B2B5E', '#271F54'],
  [-3, '#36447F', '#57356C'],
  [1, '#F3C9AA', '#F4B685'],
  [8, '#F5DFC9', '#F8D2A0'],
  [20, '#DFEBF0', '#F0E7D6'],
  [45, '#E6F0F3', '#E6F0F3'],
  [75, '#F0F4F3', '#F0F4F3'],
];
const NIGHT: Stop[] = [
  [-14, '#070D20', '#070D20'],
  [-8, '#0F1939', '#161232'],
  [-3, '#1F2952', '#35214A'],
  [1, '#5A3D3E', '#663B30'],
  [8, '#46404E', '#573F36'],
  [20, '#1F3554', '#2B3A50'],
  [45, '#213B5C', '#213B5C'],
  [75, '#1F3656', '#1F3656'],
];

/** The sky with the sun this high. Between dusk and sunset it takes the nearer side, so words on it always read. */
export function toneOf(alt: number, rising: boolean, darkMode: boolean): Tone {
  const list = darkMode ? NIGHT : DAY;
  const a = alt > -3 && alt < 1 ? (alt < -1 ? -3 : 1) : alt;
  const k = rising ? 1 : 2;
  let bg = list[0][k];
  for (let i = 1; i < list.length; i++) {
    const [lo, hi] = [list[i - 1], list[i]];
    if (a >= hi[0]) bg = hi[k];
    else {
      if (a > lo[0]) bg = blend(lo[k], hi[k], (a - lo[0]) / (hi[0] - lo[0]));
      break;
    }
  }
  const dark = darkMode || a <= -3;
  return dark
    ? { bg, ink: '#FFFFFF', sub: '#CBD6EA', line: 'rgba(255, 255, 255, 0.22)', chip: 'rgba(255, 255, 255, 0.14)', dark, night: a < -9, up: alt > -1 }
    : { bg, ink: '#0F1B2E', sub: '#3B4860', line: 'rgba(15, 27, 46, 0.18)', chip: 'rgba(255, 255, 255, 0.66)', dark, night: false, up: true };
}

export type Place = { id: string; at: [number, number] };

/** Minutes ahead of UTC on that date there. */
function offset(id: string, date: string): number {
  const zone = zoneOf(id);
  if (zone === 'Asia/Kolkata') return 330;
  try {
    const noon = new Date(`${date}T12:00:00Z`);
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hour12: false, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(noon).map((x) => [x.type, Number(x.value)]));
    return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute) - noon.getTime()) / 60_000);
  } catch {
    return 330;
  }
}

const sunThere = (w: Place, date: string, mins: number) => sunAt(new Date(Date.parse(`${date}T00:00:00Z`) + (mins - offset(w.id, date)) * 60_000), w.at[0], w.at[1]);

/** The sky at a time of day there, in minutes after midnight. */
export function skyTone(w: Place, date: string, mins: number, darkMode: boolean): Tone {
  const s = sunThere(w, date, mins);
  return toneOf(s.alt, s.rising, darkMode);
}

/** When the sun comes up and goes down there that day, in minutes after midnight; null in places where it doesn't. */
export function sunTimes(w: Place, date: string): { rise: number | null; set: number | null } {
  const edge = -0.83; // the top of the sun on the horizon, with the air bending its light
  let rise: number | null = null;
  let set: number | null = null;
  let was = sunThere(w, date, 0).alt;
  for (let m = 4; m <= 1440; m += 4) {
    const alt = sunThere(w, date, m).alt;
    if (was < edge && alt >= edge && rise == null) rise = Math.round(m - (4 * (alt - edge)) / (alt - was));
    if (was >= edge && alt < edge) set = Math.round(m - (4 * (edge - alt)) / (was - alt));
    was = alt;
  }
  return { rise, set };
}
