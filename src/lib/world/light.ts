// What the light is doing at a place right now: where the sun or moon stands, and what that does to its photo and its sky.
import { clamp, ease, mix } from './math';

export type RGB = [number, number, number];

export const hex = (h: string): RGB => {
  const n = parseInt(h.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
export const mixC = (a: RGB, b: RGB, t: number): RGB => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const mulC = (a: RGB, b: RGB): RGB => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
export const css = (c: RGB, a = 1) => `rgba(${c.map((v) => Math.round(clamp(v) * 255)).join(',')},${a})`;
/** How bright a colour is to the eye, 0..1, and how far apart two such brightnesses are (4.5 is easy to read when small, 3 when large). */
export const bright = (c: RGB) => {
  const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const apart = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
/** Screen colour to (roughly) linear light, the way the shaders do it. */
export const lin = (c: RGB): RGB => [c[0] * c[0], c[1] * c[1], c[2] * c[2]];

type Key = {
  /** The sky: overhead, half-way down, and at the horizon. */
  top: RGB;
  mid: RGB;
  hor: RGB;
  /** The sky right around the sun, and the sun or moon itself. */
  near: RGB;
  disc: RGB;
  /** Sunlight falling on the photo, and the sky's light in its shadows (linear). */
  gain: RGB;
  fill: RGB;
  sat: number;
  con: number;
  /** The colour far-away things fade into (linear), how much, and how much mist lies about. */
  air: RGB;
  haze: number;
  mist: number;
  /** Clouds: where the light catches them, and underneath (linear). */
  cloud: RGB;
  cloudLow: RGB;
  /** The sun's or moon's path on water, and how much of the sky the water shows. */
  shine: number;
  wet: number;
  lamp: RGB;
  stars: number;
  night: number;
  glow: number;
  /** The dark ground the page carries on with below. */
  ground: RGB;
};
const key = (o: { [K in keyof Key]: Key[K] | (Key[K] extends RGB ? string : never) }): Key => {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) out[k] = typeof v === 'string' ? (k === 'air' ? lin(hex(v)) : hex(v)) : v;
  return out as Key;
};

/** Words over the sky, dark or light. */
export const INK = hex('#0F1B2E');
export const PALE = hex('#FBF6EA');

const DAY = key({ top: '#4584C8', mid: '#77ACDB', hor: '#D9E7F0', near: '#FFF6E2', disc: '#FFFDF4', gain: [1.03, 1, 0.96], fill: [0, 0, 0.004], sat: 1.08, con: 1.05, air: '#C9DBE8', haze: 0.1, mist: 0.5, cloud: [1, 1, 1], cloudLow: [0.36, 0.43, 0.55], shine: 0.35, wet: 0.1, lamp: [1.5, 0.92, 0.42], stars: 0, night: 0, glow: 0.55, ground: '#122449' });
const GOLD = key({ top: '#5788BE', mid: '#A5BDCB', hor: '#F6DFB6', near: '#FFE1A2', disc: '#FFF0C8', gain: [1.12, 0.9, 0.64], fill: [0, 0.002, 0.012], sat: 1.05, con: 1.07, air: '#EBD3AA', haze: 0.2, mist: 0.65, cloud: [1, 0.85, 0.64], cloudLow: [0.4, 0.41, 0.5], shine: 0.9, wet: 0.24, lamp: [1.5, 0.92, 0.42], stars: 0, night: 0.1, glow: 0.9, ground: '#132244' });
const SET = key({ top: '#2D4980', mid: '#A78298', hor: '#F6A76D', near: '#FFB366', disc: '#FFD79A', gain: [0.62, 0.36, 0.28], fill: [0.018, 0.02, 0.05], sat: 1, con: 1.05, air: '#D98F70', haze: 0.28, mist: 0.8, cloud: [1, 0.44, 0.28], cloudLow: [0.19, 0.15, 0.25], shine: 1.3, wet: 0.5, lamp: [1.35, 0.78, 0.34], stars: 0.03, night: 0.5, glow: 1, ground: '#111C3D' });
const DUSK = key({ top: '#14224A', mid: '#444F86', hor: '#D08A78', near: '#EC9A68', disc: '#FFD9A0', gain: [0.23, 0.21, 0.31], fill: [0.008, 0.012, 0.03], sat: 0.88, con: 1.02, air: '#6A5F8A', haze: 0.32, mist: 0.75, cloud: [0.5, 0.28, 0.29], cloudLow: [0.07, 0.075, 0.14], shine: 0.35, wet: 0.6, lamp: [1.75, 1.02, 0.44], stars: 0.35, night: 0.92, glow: 0.8, ground: '#0B1433' });
const NIGHT = key({ top: '#081128', mid: '#15264D', hor: '#33507F', near: '#4A6A9C', disc: '#F6F3E8', gain: [0.092, 0.118, 0.195], fill: [0.004, 0.006, 0.014], sat: 0.66, con: 1.02, air: '#2A4068', haze: 0.3, mist: 0.65, cloud: [0.15, 0.19, 0.29], cloudLow: [0.022, 0.032, 0.062], shine: 0.55, wet: 0.6, lamp: [1.7, 0.98, 0.42], stars: 1, night: 1, glow: 0.8, ground: '#060D21' });
const RISE = key({ top: '#5E8ABD', mid: '#C0A8B6', hor: '#FBC89C', near: '#FFD097', disc: '#FFEAC0', gain: [0.72, 0.52, 0.43], fill: [0.018, 0.024, 0.05], sat: 1, con: 1.02, air: '#E3B59D', haze: 0.36, mist: 1, cloud: [1, 0.66, 0.5], cloudLow: [0.31, 0.29, 0.41], shine: 1.1, wet: 0.45, lamp: [1.35, 0.78, 0.34], stars: 0.03, night: 0.36, glow: 0.95, ground: '#122143' });
const DAWN = key({ top: '#122150', mid: '#465996', hor: '#DF9A90', near: '#F0AA8E', disc: '#FFE7C6', gain: [0.22, 0.225, 0.345], fill: [0.008, 0.013, 0.034], sat: 0.86, con: 1, air: '#5B638F', haze: 0.36, mist: 0.95, cloud: [0.42, 0.28, 0.34], cloudLow: [0.055, 0.065, 0.13], shine: 0.35, wet: 0.6, lamp: [1.15, 0.66, 0.28], stars: 0.4, night: 0.85, glow: 0.8, ground: '#0A1331' });

const EVE: [number, Key][] = [[-14, NIGHT], [-7, DUSK], [0.5, SET], [9, GOLD], [26, DAY], [90, DAY]];
const MORN: [number, Key][] = [[-14, NIGHT], [-7, DAWN], [0.5, RISE], [9, GOLD], [24, DAY], [90, DAY]];

export type Light = Key & {
  alt: number;
  sun: { x: number; y: number; r: number };
  moon: boolean;
  /** 0 new, 0.5 full */
  phase: number;
  /** The name in the sky: what it stands over (the horizon, and from and to, 0..1 up the picture), its colour, and whether that is the light one. */
  over: [number, number, number];
  text: RGB;
  dark: boolean;
};

const cols = ['top', 'mid', 'hor', 'near', 'disc', 'gain', 'fill', 'air', 'cloud', 'cloudLow', 'lamp', 'ground'] as const;
const nums = ['sat', 'con', 'haze', 'mist', 'shine', 'wet', 'stars', 'night', 'glow'] as const;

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

export type Look = {
  /** Where sky meets land, 0..1 up the picture. */
  horizon?: number;
  /** The direction it looks, degrees from north, so the sun sets on the right side. */
  faces?: number;
  half?: number;
  /** Where the moon hangs: across (-1..1) and up. */
  moon?: [number, number];
  /** Where the name stands: from and to, 0..1 up the picture. */
  name?: [number, number];
};

/** The light for a height of the sun. */
export function lightFor(o: Look & { alt: number; az?: number; rising?: boolean; phase?: number; hour?: number }): Light {
  const keys = o.rising ? MORN : EVE;
  let i = 0;
  while (i < keys.length - 2 && o.alt > keys[i + 1][0]) i++;
  const [a0, A] = keys[i];
  const [a1, B] = keys[i + 1];
  const t = ease(clamp((o.alt - a0) / (a1 - a0)));
  const out: Record<string, unknown> = {};
  for (const k of cols) out[k] = mixC(A[k], B[k], t);
  for (const k of nums) out[k] = mix(A[k], B[k], t);
  const hor = o.horizon ?? 0.36;
  const half = o.half ?? 0.36;
  const moon = o.alt < -5;
  let sun: Light['sun'];
  if (moon) {
    // It hangs where the picture has open sky, and drifts across as the night goes on.
    const u = clamp((((o.hour ?? 22) + 24 - 18) % 24) / 12) - 0.35;
    const [mx, my] = o.moon ?? [0.5, 0.58];
    sun = { x: (mx + u * 0.12) * half, y: my + 0.02 * Math.cos(u * 2.4), r: 0.027 };
  } else {
    const d = ((((o.az ?? 180) - (o.faces ?? 180) + 540) % 360) - 180) / 80;
    sun = { x: clamp(d, -0.72, 0.72) * half, y: hor + (o.alt < 0 ? o.alt * 0.013 : 0.012 + 0.5 * ease(clamp(o.alt / 60)) + 0.05 * clamp(o.alt / 8)), r: mix(0.026, 0.017, clamp(o.alt / 30)) };
  }
  return lettered({ ...(out as Key), alt: o.alt, sun, moon, phase: o.phase ?? 0.5, over: [hor, ...(o.name ?? [0.655, 0.84])] });
}

/** Part of the way from one light to another. */
export function mixLight(a: Light, b: Light, t: number): Light {
  const out: Record<string, unknown> = { ...(t < 0.5 ? a : b) };
  for (const k of cols) out[k] = mixC(a[k], b[k], t);
  for (const k of nums) out[k] = mix(a[k], b[k], t);
  out.text = mixC(a.text, b.text, t);
  // The sun doesn't slide across into the moon; it changes over half-way.
  if (a.moon === b.moon) out.sun = { x: mix(a.sun.x, b.sun.x, t), y: mix(a.sun.y, b.sun.y, t), r: mix(a.sun.r, b.sun.r, t) };
  return out as Light;
}

/** The open sky at a height of the picture, as the stage paints it: pale low down, then quickly the colour overhead. */
export const openSky = (l: Pick<Light, 'top' | 'mid' | 'hor'>, horizon: number, y: number): RGB => {
  const u = 1 - Math.exp(-3.4 * clamp((y - horizon) / (1 - horizon)));
  return u < 0.62 ? mixC(l.hor, l.mid, ease(u / 0.62)) : mixC(l.mid, l.top, ease(clamp((u - 0.62) / 0.36)));
};

/**
 * How much of the sky is lit cloud or glow at a height over the horizon (0..1), measured on the pictures themselves.
 * On a clear day the light lies low; heaps of cloud stand everywhere; a grey lid is heaviest overhead. The steps are the stage's three skies.
 */
const lit = (grey: number, up: number) => (grey > 0.55 ? 0.09 + 0.65 * up : grey > 0.12 ? 0.45 : Math.max(0.11, 0.99 - 1.14 * up));

/** How bright it is behind words in the sky. `over`: the horizon, and from and to, 0..1 up the picture. */
export const behind = (l: Pick<Light, 'top' | 'mid' | 'hor' | 'cloud'>, [horizon, from, to]: [number, number, number], grey: number) => {
  const cloud = bright([Math.sqrt(l.cloud[0]), Math.sqrt(l.cloud[1]), Math.sqrt(l.cloud[2])]);
  let sum = 0;
  for (let i = 0; i < 5; i++) {
    const y = mix(from, to, i / 4);
    sum += mix(bright(openSky(l, horizon, y)), cloud, lit(grey, clamp((y - horizon) / (1 - horizon))));
  }
  return sum / 5;
};

/** The name in the colour that reads best against its own sky, never a blend of dark and light. */
const lettered = (l: Omit<Light, 'text' | 'dark'>, grey = 0): Light => {
  const back = behind(l, l.over, grey);
  // On a clear evening the brightness lies low, so most of the name stands on darker sky than the average says.
  const dark = apart(bright(PALE), back) * (grey > 0.12 ? 1 : 1.2) > apart(bright(INK), back);
  return { ...l, dark, text: dark ? PALE : INK };
};

/** The same light on a grey day: colours washed out, the sun behind cloud, lamps on early. 0 is clear, 1 is a downpour. */
export function cloudy(l: Light, g: number): Light {
  if (!g) return l;
  const wash = (c: RGB, amt: number, dim: number): RGB => {
    const k = 1 - dim * g;
    const y = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) * k;
    return mixC([c[0] * k, c[1] * k, c[2] * k], [y * 0.96, y, y * 1.06], amt * g);
  };
  const hor = wash(l.hor, 0.85, 0.16);
  const out: Light = {
    ...l,
    top: wash(l.top, 0.8, 0.14),
    mid: wash(l.mid, 0.85, 0.16),
    hor,
    near: mixC(wash(l.near, 0.85, 0.16), hor, 0.7 * g),
    disc: mixC(l.disc, hor, 0.85 * g),
    gain: wash(l.gain, 0.6, 0.42),
    fill: mulC(l.fill, [1 + g, 1 + g, 1 + g]),
    sat: l.sat * (1 - 0.32 * g),
    con: l.con * (1 - 0.08 * g),
    air: wash(l.air, 0.85, 0.3),
    haze: Math.min(0.8, l.haze + 0.34 * g),
    mist: Math.min(1.5, l.mist + 0.75 * g),
    cloud: wash(l.cloud, 0.8, 0.34),
    cloudLow: wash(l.cloudLow, 0.8, 0.2),
    shine: l.shine * (1 - 0.95 * g),
    wet: Math.min(0.75, l.wet + 0.25 * g),
    glow: l.glow * (1 - 0.85 * g),
    stars: l.stars * (1 - g),
    night: Math.max(l.night, 0.3 * g),
  };
  // Cloud can turn a dark sky pale, and a pale one dark.
  return lettered(out, g);
}

/** The light at a place at a moment. */
export function lightAt(t: Date, lat: number, lon: number, o: Look = {}): Light {
  const s = sunAt(t, lat, lon);
  // Local solar hour is close enough to place the moon.
  const hour = (((t.getTime() / 3_600_000 + lon / 15) % 24) + 24) % 24;
  return lightFor({ ...o, alt: s.alt, az: s.az, rising: s.rising, phase: moonPhase(t), hour });
}
