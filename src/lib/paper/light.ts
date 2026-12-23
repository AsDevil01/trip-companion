// What the light is doing at a place right now: where the sun or moon stands, and the colours that go with it.
import { clamp, ease, mix } from './sheet';

export type RGB = [number, number, number];
export type Ramp = [RGB, RGB, RGB];

export const hex = (h: string): RGB => {
  const n = parseInt(h.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
export const mixC = (a: RGB, b: RGB, t: number): RGB => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const mulC = (a: RGB, b: RGB): RGB => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
export const css = (c: RGB, a = 1) => `rgba(${c.map((v) => Math.round(clamp(v) * 255)).join(',')},${a})`;

type Key = {
  top: string;
  mid: string;
  hor: string;
  /** the paper right around the sun */
  near: string;
  disc: string;
  /** what far-away things fade into */
  air: string;
  airAmt: number;
  /** light falling on everything */
  tint: string;
  /** what shadows multiply by */
  shade: string;
  /** near things sink into this */
  deep: string;
  deepAmt: number;
  rim: string;
  lamp: string;
  stars: number;
  night: number;
  glow: number;
  ring: number;
  /** words over the sky */
  text: string;
};

const DAY: Key = { top: '#2F8AD6', mid: '#7FC3EC', hor: '#FBF1D8', near: '#FFE9AC', disc: '#FFFCEE', air: '#CFE8EC', airAmt: 0.5, tint: '#FFFFFF', shade: '#6F88B4', deep: '#13264B', deepAmt: 0.5, rim: '#FFFFFF', lamp: '#FFC871', stars: 0, night: 0, glow: 0.7, ring: 0.8, text: '#0F1B2E' };
const GOLD: Key = { top: '#5B96C4', mid: '#C8D3C4', hor: '#FBD293', near: '#FFECBF', disc: '#FFF6DA', air: '#F0D9B2', airAmt: 0.62, tint: '#FFF0D6', shade: '#7D7FA6', deep: '#142449', deepAmt: 0.54, rim: '#FFE9B8', lamp: '#FFC15F', stars: 0, night: 0.12, glow: 1, ring: 0.9, text: '#0F1B2E' };
const SET: Key = { top: '#2F4C86', mid: '#B9748A', hor: '#FF9F5C', near: '#FFC98A', disc: '#FFE3B0', air: '#E3937C', airAmt: 0.58, tint: '#F0BFAE', shade: '#5F5A8E', deep: '#111D42', deepAmt: 0.64, rim: '#FFC68A', lamp: '#FFBB55', stars: 0.05, night: 0.55, glow: 1.25, ring: 1, text: '#FFF6E6' };
const DUSK: Key = { top: '#141E46', mid: '#4A4079', hor: '#D26E63', near: '#F0935F', disc: '#FFE1B4', air: '#73578C', airAmt: 0.56, tint: '#9E8CB4', shade: '#4A4B80', deep: '#0B1433', deepAmt: 0.7, rim: '#C79AB4', lamp: '#FFB84F', stars: 0.45, night: 0.92, glow: 1, ring: 1, text: '#FFF6E6' };
const NIGHT: Key = { top: '#081027', mid: '#10244B', hor: '#24487F', near: '#345C98', disc: '#FBF3DD', air: '#2B4D86', airAmt: 0.55, tint: '#6C82BC', shade: '#3E4A78', deep: '#060C1D', deepAmt: 0.72, rim: '#86A4DA', lamp: '#FFB64A', stars: 1, night: 1, glow: 0.85, ring: 1, text: '#FBF3E2' };
const RISE: Key = { top: '#4F79AE', mid: '#D8A9AE', hor: '#FFC48F', near: '#FFE0B0', disc: '#FFF0CE', air: '#EDBCA4', airAmt: 0.64, tint: '#FBDCCB', shade: '#6E6E9E', deep: '#13234A', deepAmt: 0.56, rim: '#FFDDB4', lamp: '#FFC061', stars: 0.05, night: 0.4, glow: 1.15, ring: 1, text: '#0F1B2E' };
const DAWN: Key = { top: '#101C44', mid: '#3D4C86', hor: '#DE8F84', near: '#F2AE8C', disc: '#FFE7C6', air: '#5F6399', airAmt: 0.58, tint: '#8E96C2', shade: '#474E84', deep: '#0A1330', deepAmt: 0.68, rim: '#B9B4DA', lamp: '#FFB954', stars: 0.5, night: 0.85, glow: 1, ring: 1, text: '#FFF6E6' };

const EVE: [number, Key][] = [[-14, NIGHT], [-7, DUSK], [0.5, SET], [9, GOLD], [26, DAY], [90, DAY]];
const MORN: [number, Key][] = [[-14, NIGHT], [-7, DAWN], [0.5, RISE], [9, GOLD], [24, DAY], [90, DAY]];

export type Light = { [K in keyof Key]: Key[K] extends string ? RGB : number } & {
  alt: number;
  sun: { x: number; y: number; r: number };
  moon: boolean;
  /** 0 new, 0.5 full */
  phase: number;
  /** true when words over the sky should be light */
  dark: boolean;
};

const cols = ['top', 'mid', 'hor', 'near', 'disc', 'air', 'tint', 'shade', 'deep', 'rim', 'lamp', 'text'] as const;
const nums = ['airAmt', 'deepAmt', 'stars', 'night', 'glow', 'ring'] as const;

const rad = Math.PI / 180;
/** Height and direction of the sun, in degrees, from the date and place alone. */
export function sunAt(t: Date, lat: number, lon: number) {
  const n = t.getTime() / 86_400_000 - 10957.5;
  const L = (280.46 + 0.9856474 * n) * rad;
  const g = (357.528 + 0.9856003 * n) * rad;
  const lam = L + (1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const eps = 23.439 * rad;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam));
  const dec = Math.asin(Math.sin(eps) * Math.sin(lam));
  const lst = ((18.697374558 + 24.06570982441908 * n) % 24) * 15 * rad + lon * rad;
  let H = lst - ra;
  H = Math.atan2(Math.sin(H), Math.cos(H));
  const p = lat * rad;
  const alt = Math.asin(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(p) - Math.sin(p) * Math.cos(H));
  return { alt: alt / rad, az: (az / rad + 360) % 360, rising: H < 0 };
}
/** 0 new moon, 0.5 full moon. */
export const moonPhase = (t: Date) => {
  const p = ((t.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86_400_000 / 29.530588853) % 1;
  return p < 0 ? p + 1 : p;
};

/** The light for a sun height. `faces` is the direction the picture looks, in degrees from north. */
export function lightFor(o: { alt: number; az?: number; rising?: boolean; phase?: number; horizon?: number; faces?: number; half?: number; hour?: number; moon?: [number, number] }): Light {
  const keys = o.rising ? MORN : EVE;
  let i = 0;
  while (i < keys.length - 2 && o.alt > keys[i + 1][0]) i++;
  const [a0, A] = keys[i];
  const [a1, B] = keys[i + 1];
  const t = ease(clamp((o.alt - a0) / (a1 - a0)));
  const out: Record<string, unknown> = {};
  for (const k of cols) out[k] = mixC(hex(A[k]), hex(B[k]), t);
  for (const k of nums) out[k] = mix(A[k], B[k], t);
  // Words need one clear colour, never a blend of dark and light.
  const dark = o.alt < (o.rising ? 3 : 5);
  out.text = hex(dark ? '#FBF3E2' : '#0F1B2E');
  const hor = o.horizon ?? 0.36;
  const half = o.half ?? 0.36;
  const moon = o.alt < -5;
  let sun: Light['sun'];
  if (moon) {
    // It hangs where the picture wants it, and drifts across as the night goes on.
    const u = clamp((((o.hour ?? 22) + 24 - 18) % 24) / 12) - 0.35;
    const [mx, my] = o.moon ?? [-0.2, 0.52];
    sun = { x: (mx + u * 0.22) * half, y: my + 0.03 * Math.cos(u * 2.4), r: 0.062 };
  } else {
    const d = ((((o.az ?? 180) - (o.faces ?? 180) + 540) % 360) - 180) / 80;
    sun = { x: clamp(d, -0.72, 0.72) * half, y: hor + (o.alt < 0 ? o.alt * 0.013 : 0.015 + 0.42 * ease(clamp(o.alt / 60)) + 0.05 * clamp(o.alt / 8)), r: mix(0.074, 0.05, clamp(o.alt / 40)) };
  }
  return { ...(out as object), alt: o.alt, sun, moon, phase: o.phase ?? 0.5, dark } as Light;
}

/** Part of the way from one light to another. */
export function mixLight(a: Light, b: Light, t: number): Light {
  const out: Record<string, unknown> = { ...(t < 0.5 ? a : b) };
  const A = a as unknown as Record<string, never>;
  const B = b as unknown as Record<string, never>;
  for (const k of cols) out[k] = mixC(A[k], B[k], t);
  for (const k of nums) out[k] = mix(A[k], B[k], t);
  // The sun doesn't slide across into the moon; it changes over half-way.
  if (a.moon === b.moon) out.sun = { x: mix(a.sun.x, b.sun.x, t), y: mix(a.sun.y, b.sun.y, t), r: mix(a.sun.r, b.sun.r, t) };
  return out as Light;
}
/** The same light on a grey day: colours washed out, the sun behind cloud, lamps on early. 0 is clear, 1 is a downpour. */
export function cloudy(l: Light, g: number): Light {
  if (!g) return l;
  const wash = (c: RGB, amt: number, dim: number): RGB => {
    const y = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) * (1 - dim * g);
    return mixC([c[0] * (1 - dim * g), c[1] * (1 - dim * g), c[2] * (1 - dim * g)], [y * 0.93, y * 0.99, y * 1.08], amt * g);
  };
  const hor = wash(l.hor, 0.8, 0.2);
  return {
    ...l,
    top: wash(l.top, 0.75, 0.2),
    mid: wash(l.mid, 0.8, 0.18),
    hor,
    near: mixC(wash(l.near, 0.8, 0.16), hor, 0.5 * g),
    disc: mixC(l.disc, hor, 0.8 * g),
    air: wash(l.air, 0.8, 0.16),
    airAmt: Math.min(0.85, l.airAmt + 0.14 * g),
    tint: mulC(wash(l.tint, 0.5, 0), mixC([1, 1, 1], [0.8, 0.85, 0.92], g)),
    rim: wash(l.rim, 0.6, 0.2),
    glow: l.glow * (1 - 0.75 * g),
    stars: l.stars * (1 - g),
    night: Math.max(l.night, 0.3 * g),
  };
}
/** The colour of the dark ground at the very front, for the screen that carries on below the picture. */
export function groundColour(l: Light): RGB {
  const r = lit([hex('#0A1630'), hex('#12244A'), hex('#27467A')], 1, l, { deep: 1.15 });
  return mixC(r[0], r[1], 0.84);
}
/** The light at a place at a moment. */
export function lightAt(t: Date, lat: number, lon: number, o: { horizon?: number; faces?: number; half?: number; moon?: [number, number] } = {}): Light {
  const s = sunAt(t, lat, lon);
  // Local solar hour is close enough to place the moon.
  const hour = (((t.getTime() / 3_600_000 + lon / 15) % 24) + 24) % 24;
  return lightFor({ ...o, alt: s.alt, az: s.az, rising: s.rising, phase: moonPhase(t), hour });
}

/** A sheet's own colours under this light. z is 0 far away, 1 right in front. */
export function lit(ramp: Ramp, z: number, l: Light, o: { air?: number; deep?: number } = {}): Ramp {
  const air = clamp(l.airAmt * (1 - z) ** 1.5 * (o.air ?? 1));
  const deep = clamp(l.deepAmt * z ** 1.6 * (o.deep ?? 1));
  return ramp.map((c) => mixC(mixC(mulC(c, l.tint), l.air, air), l.deep, deep)) as Ramp;
}
