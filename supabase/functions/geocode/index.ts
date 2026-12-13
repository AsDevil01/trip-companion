// Map positions for a trip: the destination town from Open-Meteo's free geocoder (GeoNames data), and the
// places in the plan looked up on OpenStreetMap data through Geoapify (when the GEOAPIFY_API_KEY secret is set),
// with one quick AI call for anything Geoapify can't find, kept only when it falls near the town. Every answer is
// stored in places_geo, so each place is looked up once, ever. places_geo.source: 'osm' = an exact spot from
// OpenStreetMap data (via Geoapify), 'ai' = Geoapify found nothing so the AI's guess stays, null = AI guess not
// checked yet (checked the next time the trip's map opens, once a key is set). Geoapify's free plan allows keeping
// results, with "Powered by Geoapify" and OpenStreetMap credited next to the map.
import { admin, askAI, caller, cors, fail, json } from './shared.ts';

type Geo = { key: string; name: string; lat: number | null; lon: number | null; source?: string | null };
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const keyOf = (name: string, area: string) => `${clean(name).toLowerCase()}|${clean(area).toLowerCase()}`.slice(0, 200);
// The dashboard also lets a space into the name, so that spelling is read too.
const GEOAPIFY = (Deno.env.get('GEOAPIFY_API_KEY') ?? Deno.env.get('GEOAPIFY API_KEY') ?? '').trim();
// Names only, never values: shows in the logs whether the map key is set, or set under a near-miss name.
console.log(`map key ${GEOAPIFY ? 'set' : 'missing'}; similar names: ${Object.keys(Deno.env.toObject()).filter((k) => /geo|apify|map/i.test(k)).join(', ') || 'none'}`);
const near = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => Math.abs(a.lat - b.lat) < 0.65 && Math.abs(a.lon - b.lon) < 0.65;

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

/** One place, searched within 60 km of the town on OpenStreetMap data. Null when nothing good is found. */
async function exactSpot(name: string, area: string, centre: { lat: number; lon: number }) {
  const u = new URL('https://api.geoapify.com/v1/geocode/search');
  u.searchParams.set('text', `${name}, ${area}`);
  u.searchParams.set('filter', `circle:${centre.lon},${centre.lat},60000|countrycode:in`);
  u.searchParams.set('bias', `proximity:${centre.lon},${centre.lat}`);
  u.searchParams.set('limit', '1');
  u.searchParams.set('lang', 'en');
  u.searchParams.set('format', 'json');
  u.searchParams.set('apiKey', GEOAPIFY);
  const r = await fetch(u, { signal: AbortSignal.timeout(6000) });
  if (r.status === 401 || r.status === 403) throw new Error('key');
  if (r.status === 429) throw new Error('quota');
  if (!r.ok) return null;
  const best = ((await r.json()).results ?? [])[0] as { lat?: number; lon?: number; result_type?: string; rank?: { confidence?: number } } | undefined;
  if (!best || !Number.isFinite(best.lat) || !Number.isFinite(best.lon)) return null;
  // A whole town or district means the place itself wasn't found.
  if (['city', 'county', 'state', 'country', 'postcode'].includes(best.result_type ?? '')) return null;
  if ((best.rank?.confidence ?? 0) < 0.4) return null;
  return { lat: best.lat!, lon: best.lon! };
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

  // Exact spots first, for places never looked up and earlier AI guesses not checked yet; a few per visit.
  const notFound = new Set<string>();
  if (GEOAPIFY) {
    const toCheck = wanted.filter((w) => {
      const g = have.get(keyOf(w.name, area));
      return !g || !g.source;
    }).slice(0, 12);
    let stop = false;
    for (let i = 0; i < toCheck.length && !stop; i += 4) {
      const batch = toCheck.slice(i, i + 4);
      const found = await Promise.all(
        batch.map((w) =>
          exactSpot(w.name, area, { lat: centre.lat!, lon: centre.lon! }).catch((e) => {
            if (/key|quota/.test(String((e as Error).message))) stop = true;
            console.error(`geoapify ${w.name}: ${e}`);
            return undefined;
          }),
        ),
      );
      const rows = batch.flatMap((w, j) => {
        const f = found[j];
        if (f === undefined) return []; // the lookup failed: try again another time
        const old = have.get(keyOf(w.name, area));
        if (!f) notFound.add(keyOf(w.name, area));
        // Not found: keep any earlier AI guess, marked as checked.
        return [f ? { key: keyOf(w.name, area), name: w.name, lat: f.lat, lon: f.lon, source: 'osm' } : old ? { ...old, source: 'ai' } : null].filter(Boolean) as Geo[];
      });
      for (const row of rows) have.set(row.key, row);
      if (rows.length) await a.from('places_geo').upsert(rows);
    }
  }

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
        return { key: keyOf(m.name, area), name: m.name, lat: ok ? p!.lat : null, lon: ok ? p!.lon : null, source: notFound.has(keyOf(m.name, area)) ? 'ai' : null };
      });
      for (const row of rows) have.set(row.key, row);
      await a.from('places_geo').upsert(rows);
    } catch (e) {
      console.error(`places lookup: ${e}`);
    }
  }

  const points = wanted
    .map((w) => ({ ...w, geo: have.get(keyOf(w.name, area)) }))
    .filter((w) => w.geo?.lat != null && w.geo?.lon != null)
    .map((w) => ({ name: w.name, day: w.day, lat: w.geo!.lat, lon: w.geo!.lon, exact: w.geo!.source === 'osm' }));
  return json({ centre: { name: area, lat: centre.lat, lon: centre.lon }, points, pending: wanted.filter((w) => !have.has(keyOf(w.name, area))).length });
});
