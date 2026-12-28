// The drawing code for the pictures, and the photos themselves, fetched the first time a screen needs them.
import { read, type Pic } from './pic';
import { PICS, SKY } from './pics';

type Kit = typeof import('./stage') & typeof import('./scene');
let kit: Promise<Kit> | null = null;
export const loadWorld = () =>
  (kit ??= Promise.all([import('./stage'), import('./scene')])
    .then(([a, b]) => ({ ...a, ...b }))
    .catch((e) => {
      // A dropped connection: let the next screen try again.
      kit = null;
      throw e;
    }));

/** The file with this place's photo. Its name changes when the photo does, so a saved copy is always right. */
export function fileOf(id: string, small: boolean): string {
  const [name, big, little] = PICS[id] ?? PICS['any:plain'];
  return `/places/${name}.${small ? `s.${little}` : big}.pic`;
}

const held = new Map<string, Promise<Pic>>();
const here = new Set<string>();
/** Whether a place's photo has arrived, so that turning to it doesn't wait. */
export const havePic = (id: string) => here.has(fileOf(id, true)) || here.has(fileOf(id, false));
/** A place's photo. The last few are kept in memory; the browser and the offline store keep the rest. */
export function getPic(id: string, small = false): Promise<Pic> {
  const url = fileOf(id, small);
  const had = held.get(url);
  if (had) {
    held.delete(url);
    held.set(url, had);
    return had;
  }
  const job = fetch(url)
    .then((r) => {
      if (!r.ok) throw new Error(`picture ${r.status}`);
      return r.arrayBuffer();
    })
    .then(read);
  held.set(url, job);
  job.then(
    () => held.has(url) && here.add(url),
    () => held.delete(url),
  );
  if (held.size > 10) {
    const oldest = held.keys().next().value as string;
    held.delete(oldest);
    here.delete(oldest);
  }
  return job;
}

/** Fetches a photo before it's asked for, when the connection has room. */
export function wantPic(id: string, small = false) {
  const net = typeof navigator === 'undefined' ? undefined : (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (net?.saveData || /2g|3g/.test(net?.effectiveType ?? '')) return;
  void getPic(id, small).catch(() => {});
}

let skies: Promise<[Blob, Blob]> | null = null;
/** Real clouds and the moon's face, shared by every picture. */
export async function loadSky() {
  skies ??= Promise.all(SKY.map((f) => fetch(`/places/${f}`).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status))))))) as Promise<[Blob, Blob]>;
  try {
    const [clouds, moon] = await skies;
    const [a, b] = await Promise.all([createImageBitmap(clouds), createImageBitmap(moon)]);
    return { clouds: a, moon: b };
  } catch {
    // A plain sky, then.
    skies = null;
    return {};
  }
}
