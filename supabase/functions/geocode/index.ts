// Map positions for a trip: the destination town from Open-Meteo's free geocoder (GeoNames data), and the
// places in the plan from one quick AI call, kept only when they fall near the town. Each place is then checked
// against OpenStreetMap (Overpass): a place of the same name near the AI's guess, or the only one near the town,
// replaces the guess with its real spot. Every answer is stored in places_geo (source 'osm' or 'ai'), so each
// place is looked up once, ever. (Nominatim refuses cloud servers and Photon's public server times out from here.)
import { admin, askAI, caller, cors, fail, json } from './shared.ts';

type Geo = { key: string; name: string; lat: number | null; lon: number | null; source?: string | null };
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const keyOf = (name: string, area: string) => `${clean(name).toLowerCase()}|${clean(area).toLowerCase()}`.slice(0, 200);
const near = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => Math.abs(a.lat - b.lat) < 0.65 && Math.abs(a.lon - b.lon) < 0.65;

const km = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const r = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};
const fold = (s: string) => clean(s).toLowerCase().replace(/[^a-z0-9 ]/g, '');

/** OpenStreetMap places with these exact names (any case) within 30 km of the town: name -> spots. */
async function osm(names: string[], centre: { lat: number; lon: number }) {
  const out = new Map<string, { lat: number; lon: number }[]>();
  // Regex specials go in brackets (no backslashes, which Overpass strings would also read); quotes and brackets go.
  const esc = (n: string) => n.replace(/["\\[\]{}^]/g, '').replace(/[.|?*+()$]/g, (ch) => `[${ch}]`);
  const alt = names.map(esc).join('|');
  const where = `(around:30000,${centre.lat.toFixed(4)},${centre.lon.toFixed(4)})`;
  const q = `[out:json][timeout:12];(nwr["name"~"^(${alt})$",i]${where};nwr["name:en"~"^(${alt})$",i]${where};);out center tags 200;`;
  const r = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'TripCompanion/1.0 (group trip planner)' },
    body: `data=${encodeURIComponent(q)}`,
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`overpass ${r.status}`);
  const els = ((await r.json()).elements ?? []) as { lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }[];
  for (const e of els) {
    const spot = e.center ?? (e.lat != null && e.lon != null ? { lat: e.lat, lon: e.lon } : null);
    if (!spot) continue;
    for (const n of [e.tags?.name, e.tags?.['name:en']]) {
      if (!n) continue;
      const k = fold(n);
      out.set(k, [...(out.get(k) ?? []), spot]);
    }
  }
  return out;
}

/** The town, matched on the state when the destination names one ("Gokarna, Karnataka"). */
async function town(destination: string) {
  const parts = destination.split(',').map(clean).filter(Boolean);
  for (const name of parts.slice(0, 2)) {
    const u = new URL('https://geocoding-api.open-meteo.com/v1/search');
    u.searchParams.set('name', name);
    u.searchParams.set('count', '10');
    u.searchParams.set('countryCode', 'IN');
    u.searchParams.set('language', 'en');
    const r = await fetch(u, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) continue;
    const results = ((await r.json()).results ?? []) as { latitude: number; longitude: number; admin1?: string; admin2?: string }[];
    if (!results.length) continue;
    const rest = parts.join(' ').toLowerCase();
    const inState = results.filter((x) => (x.admin1 && rest.includes(x.admin1.toLowerCase())) || (x.admin2 && rest.includes(x.admin2.toLowerCase().replace(/ district$/, ''))));
    const best = (inState.length ? inState : results)[0];
    return { lat: best.latitude, lon: best.longitude };
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail('Use POST', 405);
  const who = await caller(req);
  if (!who) return fail('Please reload the app and try again.', 401);
  let tripId = '';
  try {
    tripId = String((await req.json()).trip_id ?? '');
  } catch {
    return fail('Bad request');
  }
  // Row-level security: only people in the trip can see it.
  const { data: trip } = await who.db.from('trips').select('destination,plan').eq('id', tripId).maybeSingle();
  if (!trip) return fail("You're not part of this trip.", 403);
  const a = admin();

  const destination = clean(String(trip.destination ?? trip.plan?.destination ?? ''));
  const area = destination.split(',').slice(0, 2).join(',');
  const wanted: { name: string; day: number }[] = [];
  const seen = new Set<string>();
  (trip.plan?.days ?? []).forEach((d: { items?: { title?: string; place?: string; kind?: string }[] }, i: number) => {
    for (const it of d.items ?? []) {
      if (it.kind === 'travel' || it.kind === 'free') continue;
      const name = clean(String(it.place || (it.kind === 'sight' || it.kind === 'activity' ? it.title : '') || ''));
      if (!name || name.length < 3 || /^(hotel|homestay|your stay|the stay|stay|local|a local|nearby|room)\b/i.test(name)) continue;
      const k = keyOf(name, area);
      if (seen.has(k)) continue;
      seen.add(k);
      wanted.push({ name, day: i + 1 });
    }
  });

  const townKey = keyOf(area, '');
  const { data: cached } = await a.from('places_geo').select('key,name,lat,lon,source').in('key', [townKey, ...wanted.map((w) => keyOf(w.name, area))]);
  const have = new Map((cached ?? []).map((g: Geo) => [g.key, g]));

  if (!have.has(townKey) && area) {
    try {
      const t = await town(destination);
      const row = { key: townKey, name: area, lat: t?.lat ?? null, lon: t?.lon ?? null };
      have.set(townKey, row);
      await a.from('places_geo').upsert(row);
    } catch (e) {
      console.error(`town lookup: ${e}`);
    }
  }
  const centre = have.get(townKey);
  if (centre?.lat == null || centre.lon == null) return json({ centre: null, points: [], pending: wanted.length });

  const missing = wanted.filter((w) => !have.has(keyOf(w.name, area))).slice(0, 25);
  if (missing.length) {
    try {
      const r = await askAI<{ places: { name: string; lat: number; lon: number; known: boolean }[] }>({
        task: 'chat',
        system: 'You give map coordinates of places in India. Set known to false when you are not sure where a place is; never guess a spot in the town centre for an unknown place.',
        parts: [{ text: `Near ${area} (about ${centre.lat.toFixed(3)}, ${centre.lon.toFixed(3)}), give latitude and longitude for each:\n${missing.map((m) => `- ${m.name}`).join('\n')}` }],
        schema: {
          type: 'object',
          properties: { places: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, lat: { type: 'number' }, lon: { type: 'number' }, known: { type: 'boolean' } }, required: ['name', 'lat', 'lon', 'known'] } } },
          required: ['places'],
        },
        maxTokens: 2000,
        temperature: 0,
        deadlineMs: 45_000,
      });
      const byName = new Map((r.data.places ?? []).map((p) => [clean(String(p.name)).toLowerCase(), p]));
      const rows = missing.map((m, i) => {
        const p = byName.get(m.name.toLowerCase()) ?? r.data.places?.[i];
        const ok = p && p.known !== false && Number.isFinite(p.lat) && Number.isFinite(p.lon) && near({ lat: p.lat, lon: p.lon }, { lat: centre.lat!, lon: centre.lon! });
        return { key: keyOf(m.name, area), name: m.name, lat: ok ? p!.lat : null, lon: ok ? p!.lon : null };
      });
      for (const row of rows) have.set(row.key, row);
      await a.from('places_geo').upsert(rows);
    } catch (e) {
      console.error(`places lookup: ${e}`);
    }
  }

  // Check places the AI placed (or couldn't) against OpenStreetMap, once each.
  const unchecked = wanted.filter((w) => {
    const g = have.get(keyOf(w.name, area));
    return g && !g.source;
  });
  if (unchecked.length) {
    try {
      const found = await osm(
        unchecked.slice(0, 25).map((w) => w.name),
        { lat: centre.lat, lon: centre.lon },
      );
      const rows = unchecked.slice(0, 25).map((w) => {
        const g = have.get(keyOf(w.name, area))!;
        const spots = found.get(fold(w.name)) ?? [];
        const guess = g.lat != null && g.lon != null ? { lat: g.lat, lon: g.lon } : null;
        // Near the AI's guess, or the only one of that name near the town.
        const match = guess ? spots.filter((p) => km(p, guess) <= 5).sort((a, b) => km(a, guess) - km(b, guess))[0] : spots.length === 1 ? spots[0] : undefined;
        return match ? { key: g.key, name: g.name, lat: match.lat, lon: match.lon, source: 'osm' } : { key: g.key, name: g.name, lat: g.lat, lon: g.lon, source: 'ai' };
      });
      for (const row of rows) have.set(row.key, row);
      await a.from('places_geo').upsert(rows);
    } catch (e) {
      console.error(`osm check: ${e}`);
    }
  }

  const points = wanted
    .map((w) => ({ ...w, geo: have.get(keyOf(w.name, area)) }))
    .filter((w) => w.geo?.lat != null && w.geo?.lon != null)
    .map((w) => ({ name: w.name, day: w.day, lat: w.geo!.lat, lon: w.geo!.lon, exact: w.geo!.source === 'osm' }));
  return json({ centre: { name: area, lat: centre.lat, lon: centre.lon }, points, pending: wanted.filter((w) => !have.has(keyOf(w.name, area))).length });
});
