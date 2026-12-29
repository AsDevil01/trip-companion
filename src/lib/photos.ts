import { useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';

// Photos of places from Wikipedia (Wikimedia Commons, free licences). Lookups run in the person's browser,
// are batched into one request where possible and are remembered on the device.

export type Photo = { url: string; page: string };

const API = 'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*';
const SIZE = 960;
const STORE = 'tc.photos.v5';

// Short names people type, mapped to Wikipedia articles whose lead photo shows the place well.
const ALIAS: Record<string, string[]> = {
  coorg: ['Kodagu district', 'Madikeri', 'Abbey Falls'],
  kodagu: ['Kodagu district', 'Abbey Falls'],
  madikeri: ['Madikeri', 'Kodagu district'],
  chikmagalur: ['Kudremukha', 'Baba Budangiri', 'Chikmagalur'],
  chikkamagaluru: ['Kudremukha', 'Baba Budangiri', 'Chikmagalur'],
  gokarna: ['Gokarna, Karnataka', 'Om Beach'],
  hampi: ['Hampi', 'Virupaksha Temple, Hampi'],
  pondicherry: ['Promenade Beach', 'Puducherry'],
  puducherry: ['Promenade Beach', 'Puducherry'],
  pondy: ['Promenade Beach', 'Puducherry'],
  wayanad: ['Wayanad district', 'Chembra Peak', 'Banasura Sagar Dam'],
  alleppey: ['Kerala backwaters', 'Alappuzha'],
  alappuzha: ['Kerala backwaters', 'Alappuzha'],
  'alleppey and munnar': ['Kerala backwaters', 'Munnar'],
  munnar: ['Kolukkumalai', 'Anamudi', 'Munnar'],
  goa: ['Palolem Beach', 'Anjuna', 'Calangute', 'Goa'],
  lonavala: ['Rajmachi', 'Pavana Lake', 'Lonavala'],
  alibaug: ['Murud-Janjira', 'Alibag', 'Kolaba Fort'],
  alibag: ['Murud-Janjira', 'Alibag', 'Kolaba Fort'],
  igatpuri: ['Igatpuri'],
  udaipur: ['Lake Palace', 'City Palace, Udaipur', 'Lake Pichola', 'Udaipur'],
  rishikesh: ['Lakshman Jhula', 'Rishikesh'],
  jaipur: ['Hawa Mahal', 'Amber Fort', 'Jaipur'],
  mussoorie: ['Mussoorie'],
  agra: ['Taj Mahal', 'Agra'],
  manali: ['Solang Valley', 'Manali, Himachal Pradesh'],
  'araku valley': ['Araku Valley'],
  araku: ['Araku Valley'],
  mahabalipuram: ['Shore Temple', 'Mamallapuram'],
  mamallapuram: ['Shore Temple', 'Mamallapuram'],
  yercaud: ['Yercaud'],
  mahabaleshwar: ['Mahabaleshwar'],
  darjeeling: ['Darjeeling', 'Batasia Loop', 'Tiger Hill, Darjeeling'],
  shantiniketan: ['Santiniketan'],
  santiniketan: ['Santiniketan'],
  puri: ['Puri Beach', 'Jagannath Temple, Puri', 'Puri'],
  ooty: ['Ooty', 'Nilgiri Mountain Railway'],
  kodaikanal: ['Kodaikanal', 'Kodaikanal Lake'],
  varkala: ['Varkala Beach', 'Varkala'],
  mysuru: ['Mysore Palace', 'Mysore'],
  mysore: ['Mysore Palace', 'Mysore'],
  kochi: ['Kochi', 'Chinese fishing nets'],
  ladakh: ['Zanskar', 'Tso Moriri', 'Leh'],
  leh: ['Leh', 'Ladakh'],
  spiti: ['Spiti Valley', 'Spiti', 'Key Monastery'],
  andaman: ['Swaraj Dweep', 'Shaheed Dweep', 'Radhanagar Beach'],
  'andaman islands': ['Swaraj Dweep', 'Shaheed Dweep', 'Radhanagar Beach'],
  varanasi: ['Ghats in Varanasi', 'Assi Ghat', 'Varanasi'],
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
  gangtok: ['Tsomgo Lake', 'Rumtek Monastery', 'Gangtok'],
  cherrapunji: ['Living root bridge', 'Umiam Lake'],
  kashmir: ['Dal Lake', 'Gulmarg'],
  srinagar: ['Dal Lake', 'Srinagar'],
  chopta: ['Tungnath', 'Chopta'],
  bali: ['Pura Ulun Danu Bratan', 'Tanah Lot'],
  phuket: ['Ko Phi Phi Le', 'Khao Phing Kan', 'Phuket Big Buddha'],
  bangkok: ['Wat Arun', 'Wat Phra Kaew', 'Bangkok'],
  thailand: ['Wat Arun', 'Ko Phi Phi Le'],
  singapore: ['Gardens by the Bay', 'Marina Bay, Singapore'],
  'sri lanka': ['Sigiriya', 'Temple of the Tooth', 'Mirissa'],
  maldives: ['Tourism in the Maldives', 'Malé'],
  'kathmandu and pokhara': ['Phewa Lake', 'Swayambhunath'],
  nepal: ['Phewa Lake', 'Swayambhunath'],
  pokhara: ['Phewa Lake', 'Pokhara'],
  bhutan: ['Paro Taktsang', 'Punakha Dzong'],
  vietnam: ['Ha Long Bay', 'Hoàn Kiếm Lake'],
  almaty: ['Big Almaty Lake', 'Almaty'],
  langkawi: ['Langkawi Sky Bridge', 'Langkawi'],
};

// Lead images that are maps, flags or seals don't make good trip photos.
const NOT_A_PHOTO = /(map|locator|location|\.svg|flag|seal|emblem|logo|coat_of_arms|montage_of|collage|signature)/i;

const mem = new Map<string, Photo | null>();

function loadStore(): Record<string, Photo | 0> {
  if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return {};
  try {
    // Lists kept by earlier versions of the app.
    for (const k of Object.keys(localStorage)) if (k.startsWith('tc.photos.') && k !== STORE) localStorage.removeItem(k);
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

// Words that don't tell places apart ("Visit Omkareshwara Temple" is about "Omkareshwara").
const GENERIC = new Set(['the', 'a', 'an', 'of', 'and', 'in', 'at', 'to', 'near', 'visit', 'trip', 'walk', 'tour', 'sunset', 'sunrise', 'view', 'viewpoint', 'point', 'temple', 'fort', 'falls', 'waterfall', 'waterfalls', 'beach', 'lake', 'hill', 'hills', 'park', 'garden', 'gardens', 'palace', 'museum', 'market', 'bazaar', 'church', 'mosque', 'dam', 'river', 'island', 'peak', 'national', 'wildlife', 'sanctuary', 'estate', 'coffee', 'tea', 'plantation', 'town', 'city', 'old', 'new', 'road', 'street', 'india', 'karnataka', 'kerala', 'goa', 'tamil', 'nadu', 'maharashtra', 'rajasthan']);
const words = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !GENERIC.has(w));

/** Same word, allowing a plural or possessive "s" ("rajas" = "raja's", "falls" = "fall"). */
const same = (a: string, b: string) => a === b || a === `${b}s` || b === `${a}s`;

async function bySearch(q: string, about?: string): Promise<Photo | null> {
  const key = `${q}|${about ?? ''}`;
  const known = recall(`s:${key}`);
  if (known !== undefined) return known;
  const must = words(about ?? q);
  let out: Photo | null = null;
  try {
    const url = `${API}&generator=search&gsrnamespace=0&gsrlimit=6&gsrsearch=${encodeURIComponent(q)}&prop=pageimages|pageprops&ppprop=disambiguation&piprop=thumbnail&pithumbsize=${SIZE}`;
    const data = await (await fetch(url)).json();
    const pages: Page[] = (data?.query?.pages ?? []).slice().sort((a: Page, b: Page) => (a.index ?? 0) - (b.index ?? 0));
    // The page title must carry the place's own words: both of them for a two-word name like "Raja's Seat", so a
    // page about a person called Raja doesn't count.
    const relevant = (pg: Page) => {
      if (!must.length) return true;
      const t = words(pg.title);
      return must.filter((m) => t.some((w) => same(w, m))).length >= Math.min(2, must.length);
    };
    const p = pages.find((pg) => usable(pg) && relevant(pg));
    out = p ? { url: p.thumbnail!.source, page: p.title } : null;
  } catch {
    out = null;
  }
  remember(`s:${key}`, out);
  return out;
}

const BROAD_PLACE = /\b(town|area|city|centre|center|village|downtown|market area|local|nearby|around)\b/i;

const clean = (s: string) => s.replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim();

/**
 * The place in a plan item, for its photo: "Visit Raja's Seat for valley views" -> "Raja's Seat",
 * "Sunset at Raja's Seat" -> "Raja's Seat", "Walk through coffee estate to Abbey Falls" -> "Abbey Falls".
 */
export function sightPlace(it: { title: string; place?: string | null }): string {
  // A broad place ("Gokarna Town", "Old town area") says where, not what: the title names the sight then.
  if (it.place && it.place.trim() && !BROAD_PLACE.test(it.place)) return clean(it.place.split(',')[0]);
  let t = clean(it.title.split(',')[0]);
  t = t.replace(/^(visit|explore|see|tour|discover|enjoy|experience|check out)\s+(the\s+)?/i, '');
  const lead = /^(sunset|sunrise|evening|morning|afternoon|relaxed|slow|quick|short|easy|lazy|leisurely|walk|stroll|drive|trek|hike|boat ride|boating|ride|picnic|lunch|dinner|breakfast|tea|coffee|shopping|time|free time|photo stop|stop)\b/i;
  if (lead.test(t)) {
    const m = /\b(?:at|to|around|through|in|on|near|by)\s+(?:the\s+)?([^]+)$/i.exec(t);
    if (m) t = m[1];
    t = t.replace(/^.*\b(?:at|to|around|through|in|on|near|by)\s+(?:the\s+)?/i, '');
  }
  return t.replace(/\s+(for|with|and|to see|to watch)\s+.*$/i, '').trim() || clean(it.title);
}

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
    return (await bySearch(q, clean(place))) ?? (near ? await bySearch(clean(place), clean(place)) : null);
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

/** The photos of several places at once, by the name asked for. Places still being looked up are missing from it. */
export function usePhotos(places: string[], near?: string | null): Map<string, Photo | null> {
  const key = places.join('|');
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    key.split('|').forEach((p) => p && recall(`p:${`${p}|${near ?? ''}`.toLowerCase()}`) === undefined && findPhoto(p, near).then(() => live && setN((x) => x + 1)));
    return () => {
      live = false;
    };
  }, [key, near]);
  return useMemo(() => {
    const out = new Map<string, Photo | null>();
    for (const p of key.split('|')) {
      const got = p ? recall(`p:${`${p}|${near ?? ''}`.toLowerCase()}`) : undefined;
      if (got !== undefined) out.set(p, got);
    }
    return out;
    // n counts the answers that have come in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, near, n]);
}

/** The same photo, small enough for a pin or a thumbnail. (Wikimedia keeps ready-made copies at a few widths.) */
export const smallPhoto = (url: string, width: 120 | 250 | 330 | 500 = 250): string => url.replace(/\/\d+px-(?=[^/]+$)/, `/${width}px-`);

/** Starts looking up several places at once (one request for all of them). */
export function prefetchPhotos(places: string[]) {
  places.forEach((p) => findPhoto(p));
}
