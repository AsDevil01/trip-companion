// Real hotels for a trip through liteAPI (Nuitée): search with photos and live prices, hotel details
// with rooms, and the prebook and book steps of an in-app booking. Sandbox keys make test bookings.
import { caller, cors, fail, json } from './shared.ts';

/** Hotel text arrives as HTML. Keep its paragraphs and line breaks (a heading stays on its own line) and drop the tags. */
const plainText = (html: unknown, max: number) =>
  String(html ?? '')
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|div|h[1-6]|ul|ol)\s*>/gi, '\n\n')
    .replace(/<\/\s*li\s*>/gi, '\n')
    .replace(/<\s*li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max)
    .trim();

const API = 'https://api.liteapi.travel/v3.0';
const BOOK = 'https://book.liteapi.travel/v3.0';

function key() {
  const k = Deno.env.get('LITEAPI_KEY') ?? '';
  if (!k) throw new Error('nokey');
  return k.trim();
}
// liteAPI says in each rates, prebook and book reply whether the key is a sandbox key. Until we have seen one,
// guess from the key's prefix.
let sandboxSeen: boolean | null = null;
const mode = (): 'sandbox' | 'live' => (sandboxSeen !== null ? (sandboxSeen ? 'sandbox' : 'live') : /^prod/i.test(Deno.env.get('LITEAPI_KEY') ?? '') ? 'live' : 'sandbox');
// Real (paid) bookings stay off unless the owner switches them on with ALLOW_LIVE_BOOKINGS=true.
const liveAllowed = () => (Deno.env.get('ALLOW_LIVE_BOOKINGS') ?? '').toLowerCase() === 'true';

async function lite(url: string, init: RequestInit = {}, ms = 20_000) {
  const res = await fetch(url, {
    ...init,
    headers: { 'X-API-Key': key(), accept: 'application/json', ...(init.body ? { 'content-type': 'application/json' } : {}), ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(ms),
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text.slice(0, 300) };
  }
  if (typeof data?.sandbox === 'boolean') sandboxSeen = data.sandbox;
  if (!res.ok || data?.error) {
    const msg = data?.error?.message || data?.error?.description || data?.message || `${res.status}`;
    console.error(`liteapi ${url.replace(/\?.*/, '')} ${res.status}: ${String(msg).slice(0, 240)}`);
    const err = new Error(String(msg));
    (err as Error & { status?: number; code?: unknown }).status = res.status;
    (err as Error & { code?: unknown }).code = data?.error?.code;
    throw err;
  }
  return data;
}

const n = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0);
const nightsBetween = (a: string, b: string) => Math.max(1, Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000));
const isoOk = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Split a group into rooms of two (three in one room when the group is odd), unless a room count is given. */
function occupancies(people: number, rooms?: number) {
  const r = Math.max(1, Math.min(people, rooms && rooms > 0 ? rooms : Math.floor(people / 2)));
  const base = Math.floor(people / r);
  let extra = people - base * r;
  return Array.from({ length: r }, () => ({ adults: base + (extra-- > 0 ? 1 : 0) }));
}

// Whether live hotel search works: a key is set and liteAPI accepts it. Checked at most every 10 minutes.
let checked: { ok: boolean; at: number } | null = null;
async function status() {
  if (checked && Date.now() - checked.at < 10 * 60_000) return { ok: checked.ok, mode: mode() };
  let ok = false;
  try {
    // A fresh query string, so a cached reply can't hide a rejected key.
    await lite(`${API}/data/currencies?_=${Date.now()}`, {}, 8_000);
    ok = true;
  } catch (e) {
    const st = (e as Error & { status?: number }).status;
    // No key or a rejected key: off. A network hiccup: let the search try.
    ok = !((e as Error).message === 'nokey' || st === 401 || st === 403);
  }
  checked = { ok, at: Date.now() };
  return { ok, mode: mode() };
}

async function placeFor(query: string) {
  const d = await lite(`${API}/data/places?textQuery=${encodeURIComponent(query)}`, {}, 10_000);
  const list: any[] = d?.data ?? [];
  const best = list.find((p) => /locality|city|administrative_area_level_2|sublocality/i.test(String(p.types ?? p.type ?? ''))) ?? list[0];
  return best ? { placeId: String(best.placeId), name: String(best.displayName ?? best.formattedAddress ?? query) } : null;
}

function priceOf(roomType: any) {
  const rate = roomType?.rates?.[0];
  // offerRetailRate is the price for the whole offer (all rooms, all nights).
  const offer = Array.isArray(roomType?.offerRetailRate) ? roomType.offerRetailRate[0] : roomType?.offerRetailRate;
  const total = n(offer?.amount) || (roomType?.rates ?? []).reduce((sum: number, r: any) => sum + n(r?.retailRate?.total?.[0]?.amount), 0);
  const currency = String(offer?.currency ?? rate?.retailRate?.total?.[0]?.currency ?? 'INR');
  const refundable = String(rate?.cancellationPolicies?.refundableTag ?? '') === 'RFN';
  const cancelBy = rate?.cancellationPolicies?.cancelPolicyInfos?.[0]?.cancelTime ?? null;
  return { total, currency, refundable, cancelBy, roomName: String(rate?.name ?? ''), board: String(rate?.boardName ?? '') };
}

type Spot = { lat: number; lon: number };
type Rates = { data: any[]; hotels: any[] };
const FEW = 8; // fewer places than this in the town itself, and we look around it too
const AROUND = 30_000; // metres

/** One way of asking for rates. "No availability" is an answer, not a failure. */
async function ratesFor(ask: Record<string, unknown>): Promise<Rates> {
  try {
    const r = await lite(`${API}/hotels/rates`, { method: 'POST', body: JSON.stringify(ask) }, 30_000);
    return { data: r?.data ?? [], hotels: r?.hotels ?? [] };
  } catch (e) {
    if (/no availability|no (hotels|results|rates)/i.test((e as Error).message)) return { data: [], hotels: [] };
    throw e;
  }
}
const at = (h: any): Spot | null => {
  const lat = n(h?.latitude ?? h?.location?.latitude), lon = n(h?.longitude ?? h?.location?.longitude);
  return lat && lon ? { lat, lon } : null;
};
function kmBetween(a: Spot, b: Spot) {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(h));
}
/** Where the town is: what the app sent, or the middle of the hotels found in it. */
function centreOf(body: any, hotels: any[]): Spot | null {
  const lat = n(body.lat), lon = n(body.lon);
  if (lat && lon && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return { lat, lon };
  const spots = hotels.map(at).filter((x): x is Spot => !!x);
  return spots.length ? { lat: spots.reduce((s, x) => s + x.lat, 0) / spots.length, lon: spots.reduce((s, x) => s + x.lon, 0) / spots.length } : null;
}
/** Adds places not in the first list. Says whether there were any. */
function join(a: Rates, b: Rates): boolean {
  const have = new Set(a.data.map((o) => String(o.hotelId)));
  const fresh = b.data.filter((o) => !have.has(String(o.hotelId)));
  a.data.push(...fresh);
  a.hotels.push(...b.hotels);
  return fresh.length > 0;
}

async function search(body: any) {
  const checkin = body.checkin, checkout = body.checkout;
  if (!isoOk(checkin) || !isoOk(checkout)) throw new Error('dates');
  const people = Math.max(1, Math.min(16, Math.round(n(body.adults) || 2)));
  let occ = occupancies(people, n(body.rooms));
  const place = body.placeId ? { placeId: String(body.placeId), name: String(body.query ?? '') } : await placeFor(String(body.query ?? ''));
  if (!place) return { place: null, hotels: [], occupancies: occ, mode: mode() };

  const common = { checkin, checkout, currency: 'INR', guestNationality: 'IN', maxRatesPerHotel: 1, includeHotelData: true, limit: 80 };
  const around = (c: Spot) => ratesFor({ latitude: c.lat, longitude: c.lon, radius: AROUND, ...common, occupancies: occ, timeout: 8 });

  const rates = await ratesFor({ placeId: place.placeId, ...common, occupancies: occ, timeout: 10 });
  const centre = centreOf(body, rates.hotels);
  // Hill towns and beaches often have a handful of hotels: look at the villages around them too.
  let wide = false;
  if (centre && rates.data.length < FEW) wide = join(rates, await around(centre).catch(() => ({ data: [], hotels: [] })));
  // Nobody has that many rooms of that size: ask for two to a room (few places sleep three), then for one room more.
  const asked = occ.length;
  for (const r of new Set([Math.ceil(people / 2), asked + 1])) {
    if (rates.data.length || r === asked || r > people) continue;
    occ = occupancies(people, r);
    join(rates, await (centre ? around(centre) : ratesFor({ placeId: place.placeId, ...common, occupancies: occ, timeout: 8 })));
    wide = !!centre;
  }
  if (!rates.data.length) occ = occupancies(people, asked);
  console.log(`hotels search: ${rates.data.length} places, ${occ.length} rooms${wide ? ', looked around too' : ''}`);

  const offers = rates.data;
  const info = new Map<string, any>();
  for (const h of rates.hotels) info.set(String(h.id), h);

  // Older responses carry no hotel data: fetch it for the hotels we have prices for.
  const missing = offers.map((o) => String(o.hotelId)).filter((id) => !info.has(id)).slice(0, 15);
  if (missing.length) {
    const got = await Promise.allSettled(missing.map((id) => lite(`${API}/data/hotel?hotelId=${encodeURIComponent(id)}&timeout=4`, {}, 8_000)));
    got.forEach((g, i) => g.status === 'fulfilled' && g.value?.data && info.set(missing[i], g.value.data));
  }

  const nights = nightsBetween(checkin, checkout);
  const hotels = offers
    .map((o) => {
      const h = info.get(String(o.hotelId)) ?? {};
      const rt = o.roomTypes?.[0];
      const p = priceOf(rt);
      const photos = [h.main_photo, h.thumbnail, ...(Array.isArray(h.hotelImages) ? h.hotelImages.map((x: any) => x?.urlHd ?? x?.url) : [])].filter(Boolean).slice(0, 8);
      return {
        id: String(o.hotelId),
        name: String(h.name ?? 'Hotel'),
        stars: n(h.stars ?? h.starRating) || null,
        rating: n(h.rating ?? h.reviewScore) || null,
        reviews: n(h.review_count ?? h.reviewCount) || null,
        address: String(h.address ?? ''),
        area: String(h.city_name ?? h.city ?? ''),
        tags: (Array.isArray(h.tags) ? h.tags : []).map((t: unknown) => String(t)).slice(0, 4),
        photo: photos[0] ?? null,
        photos: Array.from(new Set(photos)),
        offerId: String(rt?.offerId ?? ''),
        total: p.total,
        perNight: p.total ? Math.round(p.total / nights) : 0,
        currency: p.currency,
        refundable: p.refundable,
        roomName: p.roomName,
        board: p.board,
        lat: at(h)?.lat ?? null,
        lng: at(h)?.lon ?? null,
        km: centre && at(h) ? Math.round(kmBetween(centre, at(h)!)) : null,
      };
    })
    .filter((h) => h.offerId && h.total > 0)
    .slice(0, 40);

  return { place, nights, occupancies: occ, hotels, wide, mode: mode() };
}

async function details(body: any) {
  const hotelId = String(body.hotelId ?? '');
  if (!hotelId) throw new Error('hotel');
  const [hd, rates] = await Promise.all([
    lite(`${API}/data/hotel?hotelId=${encodeURIComponent(hotelId)}&timeout=6`, {}, 12_000),
    isoOk(body.checkin) && isoOk(body.checkout)
      ? lite(`${API}/hotels/rates`, {
          method: 'POST',
          body: JSON.stringify({ hotelIds: [hotelId], checkin: body.checkin, checkout: body.checkout, currency: 'INR', guestNationality: 'IN', occupancies: occupancies(Math.max(1, n(body.adults) || 2), n(body.rooms)), timeout: 12, roomMapping: true }),
        }, 30_000).catch((e) => ({ error: String(e.message) }))
      : Promise.resolve(null),
  ]);
  const h = hd?.data ?? {};
  const roomPhotos = new Map<string, string[]>();
  for (const r of h.rooms ?? []) roomPhotos.set(String(r.id), (r.photos ?? []).map((p: any) => p?.hd_url ?? p?.url).filter(Boolean));

  const nights = isoOk(body.checkin) && isoOk(body.checkout) ? nightsBetween(body.checkin, body.checkout) : 1;
  const rooms = ((rates as any)?.data?.[0]?.roomTypes ?? [])
    .map((rt: any) => {
      const p = priceOf(rt);
      const mapped = String(rt?.rates?.[0]?.mappedRoomId ?? '');
      return {
        offerId: String(rt.offerId),
        name: p.roomName || 'Room',
        board: p.board,
        total: p.total,
        perNight: p.total ? Math.round(p.total / nights) : 0,
        currency: p.currency,
        refundable: p.refundable,
        cancelBy: p.cancelBy,
        photos: roomPhotos.get(mapped) ?? [],
      };
    })
    .filter((r: any) => r.offerId && r.total > 0)
    .sort((a: any, b: any) => a.total - b.total)
    .slice(0, 12);

  return {
    hotel: {
      id: hotelId,
      name: String(h.name ?? ''),
      description: plainText(h.hotelDescription, 1400),
      important: plainText(h.hotelImportantInformation, 600),
      photos: Array.from(new Set([h.main_photo, ...(h.hotelImages ?? []).map((x: any) => x?.urlHd ?? x?.url)].filter(Boolean))).slice(0, 14),
      stars: n(h.starRating) || null,
      rating: n(h.rating) || null,
      reviews: n(h.reviewCount) || null,
      address: String(h.address ?? ''),
      city: String(h.city ?? ''),
      facilities: (h.hotelFacilities ?? []).map((f: any) => String(f?.name ?? f)).filter(Boolean).slice(0, 16),
      checkinTime: String(h.checkinCheckoutTimes?.checkin ?? ''),
      checkoutTime: String(h.checkinCheckoutTimes?.checkout ?? ''),
      lat: n(h.location?.latitude) || null,
      lng: n(h.location?.longitude) || null,
    },
    rooms,
    ratesError: (rates as any)?.error ?? null,
    mode: mode(),
  };
}

async function prebook(body: any) {
  const offerId = String(body.offerId ?? '');
  if (!offerId) throw new Error('offer');
  if (mode() === 'live' && !liveAllowed()) throw new Error('live-off');
  const d = await lite(`${BOOK}/rates/prebook`, { method: 'POST', body: JSON.stringify({ offerId, usePaymentSdk: true }) }, 40_000);
  const p = d?.data ?? {};
  return {
    prebookId: String(p.prebookId ?? ''),
    transactionId: String(p.transactionId ?? ''),
    secretKey: String(p.secretKey ?? ''),
    price: n(p.price),
    currency: String(p.currency ?? 'INR'),
    hotelId: String(p.hotelId ?? ''),
    mode: mode(),
  };
}

async function book(body: any) {
  const holder = body.holder ?? {};
  if (mode() === 'live' && !liveAllowed()) throw new Error('live-off');
  if (!body.prebookId || !body.transactionId || !holder.firstName || !holder.email || !holder.phone) throw new Error('booking details');
  const h = {
    firstName: String(holder.firstName).slice(0, 40),
    lastName: String(holder.lastName ?? '').slice(0, 40) || '-',
    email: String(holder.email).slice(0, 120),
    phone: String(holder.phone).replace(/[^\d+]/g, '').slice(0, 16),
  };
  // One guest name per room; the holder's name is used for every room.
  const rooms = Math.max(1, Math.min(9, Math.round(n(body.rooms) || 1)));
  const guests = Array.from({ length: rooms }, (_, i) => ({ occupancyNumber: i + 1, firstName: h.firstName, lastName: h.lastName, email: h.email }));
  const d = await lite(`${BOOK}/rates/book`, {
    method: 'POST',
    body: JSON.stringify({
      prebookId: String(body.prebookId),
      holder: h,
      payment: { method: 'TRANSACTION_ID', transactionId: String(body.transactionId) },
      guests,
      clientReference: String(body.reference ?? '').slice(0, 60) || undefined,
    }),
  }, 45_000);
  const b = d?.data ?? {};
  return {
    bookingId: String(b.bookingId ?? ''),
    status: String(b.status ?? ''),
    confirmation: String(b.hotelConfirmationCode ?? b.supplierBookingId ?? ''),
    checkin: String(b.checkin ?? ''),
    checkout: String(b.checkout ?? ''),
    hotelName: String(b.hotel?.name ?? ''),
    price: n(b.price),
    currency: String(b.currency ?? 'INR'),
    mode: mode(),
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail('Use POST', 405);
  const who = await caller(req);
  if (!who) return fail('Please reload the app and try again.', 401);
  let body: any;
  try {
    body = await req.json();
  } catch {
    return fail('Bad request');
  }
  try {
    switch (body.action) {
      case 'search':
        return json(await search(body));
      case 'details':
        return json(await details(body));
      case 'prebook':
        return json(await prebook(body));
      case 'book':
        return json(await book(body));
      case 'status':
        return json(await status());
      default:
        return fail('Unknown action');
    }
  } catch (e) {
    const msg = String((e as Error).message);
    if (msg === 'nokey') return fail('Hotel search is not switched on yet.', 503);
    if (msg === 'dates') return fail('Pick your dates first.');
    if (msg === 'live-off') return fail('Booking is switched off in this test version. Nothing was charged.', 403);
    const st = (e as Error & { status?: number }).status;
    // liteAPI refused the key itself: same as no key, so people see the AI's picks instead of "try again".
    if (st === 401) {
      console.error(`hotels ${body.action}: liteAPI rejected the key (401). Check LITEAPI_KEY.`);
      return fail('Hotel search is not switched on yet.', 503);
    }
    console.error(`hotels ${body.action} failed: ${msg.slice(0, 300)}`);
    return fail(
      body.action === 'book'
        ? "The booking didn't go through. Nothing was charged."
        : body.action === 'prebook'
          ? 'That room just changed. Pick it again or try another.'
          : "Couldn't load hotels right now. Try again in a moment.",
      st && st >= 400 && st < 500 ? 400 : 502,
    );
  }
});
