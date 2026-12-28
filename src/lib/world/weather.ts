// What it's like at a place right now, so its picture can rain when it rains there. Open-Meteo: free, no key.
// Places asked for at the same moment go in one request, and the answer is kept for a while.
import { useEffect, useState } from 'react';

import { getItem, setItem } from '@/lib/storage';

export type Air = {
  temp: number;
  /** How hard it's raining, 0..1. */
  rain: number;
  /** How much cloud hides the sky, 0..1. */
  grey: number;
  snow: boolean;
  /** "Rain", "Snow", "Fog", or nothing when it's dry. */
  word: string | null;
};
type At = [number, number];
type Kept = { t: number; temp: number; code: number; cloud: number };

const STORE = 'weather.now.v1';
const FRESH = 40 * 60_000;
const kept = new Map<string, Kept>();
const waiting = new Map<string, At>();
const heard = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let read: Promise<void> | null = null;
let failed = 0;

const keyOf = (at: At) => `${at[0].toFixed(2)},${at[1].toFixed(2)}`;
const fresh = (k: string) => {
  const w = kept.get(k);
  return w && Date.now() - w.t < FRESH ? w : null;
};

function readStore() {
  read ??= getItem<Record<string, Kept>>(STORE, {}).then((saved) => {
    for (const [k, w] of Object.entries(saved)) if (w && Date.now() - w.t < FRESH && !kept.has(k)) kept.set(k, w);
  });
  return read;
}

async function ask() {
  timer = null;
  await readStore();
  const todo = [...waiting.values()].filter((at) => !fresh(keyOf(at)));
  waiting.clear();
  if (todo.length) {
    try {
      const list = (i: 0 | 1) => todo.map((at) => at[i].toFixed(2)).join(',');
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${list(0)}&longitude=${list(1)}&current=temperature_2m,weather_code,cloud_cover`);
      if (!r.ok) throw new Error(String(r.status));
      const j = await r.json();
      (Array.isArray(j) ? j : [j]).forEach((p, i) => {
        const now = p?.current;
        if (todo[i] && typeof now?.temperature_2m === 'number') kept.set(keyOf(todo[i]), { t: Date.now(), temp: now.temperature_2m, code: now.weather_code ?? 0, cloud: now.cloud_cover ?? 0 });
      });
      const recent = [...kept].sort((a, b) => b[1].t - a[1].t).slice(0, 40);
      setItem(STORE, Object.fromEntries(recent));
    } catch {
      // No weather, no harm: the pictures keep a clear sky. Don't keep asking.
      failed = Date.now();
    }
  }
  heard.forEach((fn) => fn());
}

/** Gets the weather for these places ready, in one request. */
export function wantWeather(places: At[]) {
  if (Date.now() - failed < 5 * 60_000) return;
  let any = false;
  for (const at of places) {
    if (fresh(keyOf(at))) continue;
    waiting.set(keyOf(at), at);
    any = true;
  }
  if (any && !timer) timer = setTimeout(() => void ask(), 60);
}

/** WMO weather code and cloud cover, as a picture needs them. */
export function airOf(code: number, cloud: number, temp: number): Air {
  const dry = { temp: Math.round(temp), rain: 0, snow: false, word: null, grey: Math.min(0.32, Math.max(0, cloud - 40) / 180) };
  if (code === 45 || code === 48) return { ...dry, grey: 0.6, word: 'Fog' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { ...dry, grey: 0.5, snow: true, word: 'Snow' };
  if (code >= 95) return { ...dry, rain: 1, grey: 0.9, word: 'Storm' };
  if (code >= 51) {
    const hard = code === 65 || code === 67 || code === 82 ? 1 : code === 63 || code === 81 ? 0.75 : code >= 61 ? 0.55 : 0.35;
    return { ...dry, rain: hard, grey: 0.5 + hard * 0.35, word: hard < 0.4 ? 'Drizzle' : 'Rain' };
  }
  return dry;
}

/** The weather at a place now, or null until it's known (or can't be). Pass null to not ask. */
export function useAir(at: At | null): Air | null {
  const key = at ? keyOf(at) : '';
  const [, again] = useState(0);
  useEffect(() => {
    if (!key) return;
    const [lat, lon] = key.split(',').map(Number);
    const hear = () => again((v) => v + 1);
    heard.add(hear);
    // After the first view is drawn; the picture doesn't wait for it.
    const first = setTimeout(() => wantWeather([[lat, lon]]), 500);
    const later = setInterval(() => wantWeather([[lat, lon]]), FRESH);
    return () => {
      heard.delete(hear);
      clearTimeout(first);
      clearInterval(later);
    };
  }, [key]);
  const w = key ? fresh(key) : null;
  return w ? airOf(w.code, w.cloud, w.temp) : null;
}
