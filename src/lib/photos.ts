import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

// Photos of places from Wikipedia (Wikimedia Commons, free licences). Lookups run in the person's browser,
// are batched into one request where possible and are remembered on the device.

export type Photo = { url: string; page: string };

const API = 'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*';
const SIZE = 960;
const STORE = 'tc.photos.v2';

// Short names people type, mapped to Wikipedia articles whose lead photo shows the place well.
const ALIAS: Record<string, string[]> = {
  coorg: ['Kodagu district', 'Abbey Falls', 'Madikeri'],
  kodagu: ['Kodagu district', 'Abbey Falls'],
  madikeri: ['Madikeri', 'Kodagu district'],
  chikmagalur: ['Chikmagalur', 'Mullayanagiri', 'Kudremukh'],
  chikkamagaluru: ['Chikmagalur', 'Mullayanagiri'],
  gokarna: ['Gokarna, Karnataka', 'Om Beach'],
  hampi: ['Hampi', 'Virupaksha Temple, Hampi'],
  pondicherry: ['Puducherry', 'Promenade Beach'],
  puducherry: ['Puducherry', 'Promenade Beach'],
  pondy: ['Puducherry'],
  wayanad: ['Wayanad district', 'Chembra Peak', 'Banasura Sagar Dam'],
  alleppey: ['Kerala backwaters', 'Alappuzha'],
  alappuzha: ['Kerala backwaters', 'Alappuzha'],
  'alleppey and munnar': ['Kerala backwaters', 'Munnar'],
  munnar: ['Munnar'],
  goa: ['Palolem Beach', 'Goa', 'Baga Beach'],
  lonavala: ['Lonavala', 'Rajmachi'],
  alibaug: ['Alibag', 'Kolaba Fort'],
  alibag: ['Alibag', 'Kolaba Fort'],
  igatpuri: ['Igatpuri'],
  udaipur: ['Lake Pichola', 'Udaipur', 'City Palace, Udaipur'],
  rishikesh: ['Rishikesh', 'Lakshman Jhula'],
  jaipur: ['Hawa Mahal', 'Jaipur', 'Amber Fort'],
  mussoorie: ['Mussoorie'],
  agra: ['Taj Mahal', 'Agra'],
  manali: ['Manali, Himachal Pradesh', 'Solang Valley'],
  'araku valley': ['Araku Valley'],
  araku: ['Araku Valley'],
  mahabalipuram: ['Shore Temple', 'Mamallapuram'],
  mamallapuram: ['Shore Temple', 'Mamallapuram'],
  yercaud: ['Yercaud'],
  mahabaleshwar: ['Mahabaleshwar'],
  darjeeling: ['Darjeeling', 'Darjeeling Himalayan Railway'],
  shantiniketan: ['Santiniketan'],
  santiniketan: ['Santiniketan'],
  puri: ['Puri', 'Jagannath Temple, Puri'],
  ooty: ['Ooty', 'Nilgiri Mountain Railway'],
  kodaikanal: ['Kodaikanal', 'Kodaikanal Lake'],
  varkala: ['Varkala', 'Varkala Beach'],
  mysuru: ['Mysore Palace', 'Mysore'],
  mysore: ['Mysore Palace', 'Mysore'],
  kochi: ['Kochi', 'Chinese fishing nets'],
  ladakh: ['Ladakh', 'Pangong Tso'],
  leh: ['Leh', 'Pangong Tso'],
  spiti: ['Spiti Valley', 'Key Monastery'],
  andaman: ['Radhanagar Beach', 'Andaman Islands'],
  'andaman islands': ['Radhanagar Beach', 'Andaman Islands'],
  varanasi: ['Varanasi', 'Ghats in Varanasi'],
  jaisalmer: ['Jaisalmer Fort', 'Jaisalmer'],
  kasol: ['Kasol', 'Parvati Valley'],
  nainital: ['Nainital', 'Naini Lake'],
  shimla: ['Shimla'],
  bengaluru: ['Bangalore Palace', 'Bangalore'],
  bangalore: ['Bangalore Palace', 'Bangalore'],
  mumbai: ['Gateway of India', 'Mumbai'],
  delhi: ['India Gate', 'Delhi'],
  hyderabad: ['Charminar', 'Hyderabad'],
  chennai: ['Marina Beach', 'Chennai'],
  kolkata: ['Victoria Memorial, Kolkata', 'Kolkata'],
  pune: ['Shaniwar Wada', 'Pune'],
};

// Lead images that are maps, flags or seals don't make good trip photos.
const NOT_A_PHOTO = /(map|locator|location|\.svg|flag|seal|emblem|logo|coat_of_arms|montage_of|collage|signature)/i;

const mem = new Map<string, Photo | null>();

function loadStore(): Record<string, Photo | 0> {
  if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return {};
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? '{}') ?? {};
  } catch {
    return {};
  }
}
let stored: Record<string, Photo | 0> | null = null;
function remember(key: string, p: Photo | null) {
  mem.set(key, p);
  if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return;
  try {
    stored = stored ?? loadStore();
    stored[key] = p ?? 0;
    const keys = Object.keys(stored);
    if (keys.length > 400) for (const k of keys.slice(0, keys.length - 400)) delete stored[k];
    localStorage.setItem(STORE, JSON.stringify(stored));
  } catch {
    // storage full or blocked: memory is enough
  }
}
function recall(key: string): Photo | null | undefined {
  if (mem.has(key)) return mem.get(key);
  stored = stored ?? loadStore();
  if (key in stored) {
    const v = stored[key];
    mem.set(key, v || null);
    return v || null;
  }
  return undefined;
}

type Page = { title: string; missing?: boolean; index?: number; thumbnail?: { source: string }; pageprops?: { disambiguation?: string } };
const usable = (p?: Page) => !!p && !p.missing && !p.pageprops?.disambiguation && !!p.thumbnail?.source && !NOT_A_PHOTO.test(fileName(p.thumbnail.source));

/** The image's file name, without the folder or the tracking query Wikipedia adds. */
function fileName(url: string) {
  const path = url.split('?')[0];
  try {
    return decodeURIComponent(path.slice(path.lastIndexOf('/') + 1));
  } catch {
    return path;
  }
}

// ---------- batched title lookups ----------
let batch: Map<string, ((p: Photo | null) => void)[]> = new Map();
let timer: ReturnType<typeof setTimeout> | null = null;

async function runBatch(titles: Map<string, ((p: Photo | null) => void)[]>) {
  const list = Array.from(titles.keys());
  const results = new Map<string, Photo | null>();
  for (let i = 0; i < list.length; i += 40) {
    const chunk = list.slice(i, i + 40);
    try {
      const url = `${API}&redirects=1&prop=pageimages|pageprops&ppprop=disambiguation&piprop=thumbnail&pithumbsize=${SIZE}&pilimit=50&titles=${encodeURIComponent(chunk.join('|'))}`;
      const res = await fetch(url);
      const data = await res.json();
      const q = data?.query ?? {};
      const follow = (t: string) => {
        let x = t;
        for (const n of q.normalized ?? []) if (n.from === x) x = n.to;
        for (const r of q.redirects ?? []) if (r.from === x) x = r.to;
        return x;
      };
      const pages: Page[] = q.pages ?? [];
      for (const t of chunk) {
        const p = pages.find((pg) => pg.title === follow(t));
        results.set(t, usable(p) ? { url: p!.thumbnail!.source, page: p!.title } : null);
      }
    } catch {
      for (const t of chunk) if (!results.has(t)) results.set(t, null);
    }
  }
  for (const [t, waiters] of titles) {
    const p = results.get(t) ?? null;
    remember(`t:${t}`, p);
    waiters.forEach((w) => w(p));
  }
}

function byTitle(title: string): Promise<Photo | null> {
  const known = recall(`t:${title}`);
  if (known !== undefined) return Promise.resolve(known);
  return new Promise((resolve) => {
    const waiters = batch.get(title) ?? [];
    waiters.push(resolve);
    batch.set(title, waiters);
    if (!timer)
      timer = setTimeout(() => {
        const b = batch;
        batch = new Map();
        timer = null;
        runBatch(b);
      }, 25);
  });
}

async function bySearch(q: string): Promise<Photo | null> {
  const known = recall(`s:${q}`);
  if (known !== undefined) return known;
  let out: Photo | null = null;
  try {
    const url = `${API}&generator=search&gsrnamespace=0&gsrlimit=6&gsrsearch=${encodeURIComponent(q)}&prop=pageimages|pageprops&ppprop=disambiguation&piprop=thumbnail&pithumbsize=${SIZE}`;
    const data = await (await fetch(url)).json();
    const pages: Page[] = (data?.query?.pages ?? []).slice().sort((a: Page, b: Page) => (a.index ?? 0) - (b.index ?? 0));
    const p = pages.find(usable);
    out = p ? { url: p.thumbnail!.source, page: p.title } : null;
  } catch {
    out = null;
  }
  remember(`s:${q}`, out);
  return out;
}

const clean = (s: string) => s.replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim();

/** Candidate article titles for a place name, best first. */
export function titlesFor(place: string): string[] {
  const c = clean(place);
  const key = c.toLowerCase();
  const head = c.split(',')[0].trim();
  return Array.from(new Set([...(ALIAS[key] ?? ALIAS[head.toLowerCase()] ?? []), c, head].filter(Boolean)));
}

const pending = new Map<string, Promise<Photo | null>>();

/**
 * Finds a photo for a place or sight. `near` adds context for the search fallback (e.g. the trip's destination
 * for a sight called "Raja's Seat").
 */
export function findPhoto(place: string, near?: string | null): Promise<Photo | null> {
  const key = `${place}|${near ?? ''}`.toLowerCase();
  const done = recall(`p:${key}`);
  if (done !== undefined) return Promise.resolve(done);
  const running = pending.get(key);
  if (running) return running;
  const job = (async () => {
    for (const t of titlesFor(place)) {
      const p = await byTitle(t);
      if (p) return p;
    }
    const q = near ? `${clean(place)} ${clean(near)}` : `${clean(place)} India`;
    return (await bySearch(q)) ?? (near ? await bySearch(clean(place)) : null);
  })().then((p) => {
    remember(`p:${key}`, p);
    pending.delete(key);
    return p;
  });
  pending.set(key, job);
  return job;
}

/** The photo for a place: undefined while looking, null when there is none. */
export function usePhoto(place?: string | null, near?: string | null): Photo | null | undefined {
  const key = place ? `${place}|${near ?? ''}`.toLowerCase() : '';
  const [, setFound] = useState(0);
  const known = place ? recall(`p:${key}`) : null;
  useEffect(() => {
    if (!place || known !== undefined) return;
    let live = true;
    // The answer lands in the shared cache; this just asks for a fresh render.
    findPhoto(place, near).then(() => live && setFound((n) => n + 1));
    return () => {
      live = false;
    };
  }, [key, place, near, known]);
  return known;
}

/** Starts looking up several places at once (one request for all of them). */
export function prefetchPhotos(places: string[]) {
  places.forEach((p) => findPhoto(p));
}
