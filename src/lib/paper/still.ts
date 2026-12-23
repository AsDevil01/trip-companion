// Still paper pictures for lists, headers and empty screens. One hidden canvas draws them all, one at a time,
// and hands back small images that are kept for the visit.
import { gpuTier } from '@/lib/gpu';

import type { Mode } from './kit';
import { letters } from './letters';
import { lightAt, sunAt } from './light';
import { loadPaper } from './load';
import type { Stage } from './stage';

export type StillAsk = {
  id: string;
  place: string;
  at: [number, number];
  w: number;
  h: number;
  name?: string;
  local?: string;
  people?: number;
  mode?: Mode | null;
  lit?: number;
  base?: number;
  roof?: number;
  /** The moment to light it for; now by default. */
  when?: number;
  /** Closer in on the people, for very small pictures. */
  walk?: number;
  /** Pixels per unit of size; the screen's own by default. */
  sharp?: number;
};

const kept = new Map<string, Promise<string | null>>();
const QUARTER = 900_000;
let desk: { stage: Stage; canvas: HTMLCanvasElement } | null = null;
let clear = 0;
let line: Promise<unknown> = Promise.resolve();

const keyOf = (a: StillAsk) => [a.id, a.place, a.w, a.h, a.name ?? '', a.people ?? 0, a.mode ?? '', Math.round((a.lit ?? 1) * 8), a.base ?? '', a.roof ?? '', a.walk ?? 0, a.sharp ?? 0, Math.floor((a.when ?? Date.now()) / QUARTER)].join('|');

/** Late golden light at a place on a day, for pictures that shouldn't depend on when they were made. */
export function goldenHour(lat: number, lon: number, date?: string | null): number {
  const noon = new Date(`${date ?? new Date().toISOString().slice(0, 10)}T12:00:00Z`).getTime() - (lon / 15) * 3_600_000;
  let best = noon;
  let off = Infinity;
  for (let m = 180; m < 480; m += 4) {
    const t = noon + m * 60_000;
    const d = Math.abs(sunAt(new Date(t), lat, lon).alt - 5.5);
    if (d < off) {
      off = d;
      best = t;
    }
  }
  return best;
}

export function still(a: StillAsk): Promise<string | null> {
  const key = keyOf(a);
  const had = kept.get(key);
  if (had) return had;
  const job = line.then(() => draw(a)).catch(() => null);
  line = job;
  kept.set(key, job);
  if (kept.size > 60) {
    const [old, url] = kept.entries().next().value as [string, Promise<string | null>];
    kept.delete(old);
    // Long after it left the screen.
    void url.then((u) => u && setTimeout(() => URL.revokeObjectURL(u), 60_000));
  }
  return job;
}

async function draw(a: StillAsk): Promise<string | null> {
  if (gpuTier() === 'none' || a.w < 8 || a.h < 8) return null;
  const [k] = await Promise.all([loadPaper(), letters(a.name, a.local)]);
  if (!desk || desk.canvas.width === 0) {
    const canvas = document.createElement('canvas');
    desk = { canvas, stage: new k.Stage({ canvas, quality: gpuTier() === 'high' ? 'high' : 'low', still: true, manual: true, onLost: () => (desk = null) }) };
  }
  const { stage, canvas } = desk;
  const sc = k.scene(a.id, { words: a.name ? { name: a.name, local: a.local } : undefined, people: a.people ?? 0, mode: a.mode ?? null, base: a.base, roof: a.roof }, a.place);
  // Forget the last picture first, so a new shape doesn't cut it again.
  stage.sleep();
  stage.setSharp(a.sharp ?? Math.min(gpuTier() === 'high' ? 2 : 1.25, window.devicePixelRatio || 1));
  stage.resize(a.w, a.h);
  stage.setLight(lightAt(new Date(a.when ?? Date.now()), a.at[0], a.at[1], { horizon: sc.horizon, faces: sc.faces, moon: sc.moon, half: a.w / a.h / 2 }));
  stage.setLit(a.lit ?? 1, true);
  stage.setWalk(a.walk ?? 0);
  stage.show(sc, 'cut');
  stage.draw();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', 0.9));
  // Give the graphics memory back once things go quiet.
  window.clearTimeout(clear);
  clear = window.setTimeout(() => {
    desk?.stage.dispose();
    desk = null;
  }, 8000);
  return blob ? URL.createObjectURL(blob) : null;
}
