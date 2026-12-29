import { track } from './analytics';
import { newId } from './id';
import { niceError, supabase } from './supabase';
import { isOffline, savedTrips, saveTrips } from './offline';
import type { FitJob } from './pending';
import type { Booking, Expense, HotelBooking, HotelDetails, HotelSearch, Member, Message, ParsedTrip, PlanRequest, Prebook, RoomOffer, Settlement, TicketFields, Trip, TripPerson, TripPlan } from './types';

const APP_VERSION = '2026.12.08';

async function fn<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    // Pull the readable message out of the function's JSON reply when there is one.
    let msg = error.message;
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const j = await ctx.json();
        msg = j?.message ?? j?.error ?? msg;
      } catch {
        // keep the generic message
      }
    }
    throw new Error(msg);
  }
  if (data && typeof data === 'object' && 'error' in (data as object)) throw new Error(String((data as { message?: string; error: string }).message ?? (data as { error: string }).error));
  return data as T;
}

// ---------- trips ----------
export async function myTrips(): Promise<Trip[]> {
  const { data, error } = await supabase.from('trips').select('*').order('start_date', { ascending: true, nullsFirst: false });
  if (error) {
    // No signal: the list saved on this device last time.
    const saved = isOffline(error) ? await savedTrips<Trip>() : null;
    if (saved) return saved.data;
    throw new Error(niceError(error));
  }
  saveTrips(data ?? []).catch(() => {});
  return (data ?? []) as Trip[];
}

/** Reads a typed trip request ("3 of us, Coorg, long weekend, veg, bus") into fields the plan screen can fill. */
/** Reads a typed trip request, a pasted link (blog, reel, video) in it, or a screenshot of a travel post. */
export async function parseTrip(text: string, homeCity: string, today: string, shot?: { data: string; mime: string } | null): Promise<ParsedTrip> {
  const t0 = Date.now();
  const out = await fn<ParsedTrip>('parse-trip', { text, home_city: homeCity, today, ...(shot ? { image: shot.data, mime: shot.mime } : {}) });
  track('trip_text_parsed', {
    ms: Date.now() - t0,
    got_place: !!out.destination,
    got_dates: !!out.start_date,
    got_people: !!out.travellers,
    got_budget: !!out.budget_per_person,
    got_modes: out.modes?.length ?? 0,
    source: out.source?.kind ?? 'typed',
    source_read: out.source ? out.source.ok : null,
  });
  return out;
}

export async function planTrip(req: PlanRequest): Promise<{ trip_id: string }> {
  track('plan_requested', { length: req.length, who: req.who, travellers: req.travellers, typed: !!req.text, destination_given: !!req.destination });
  const out = await fn<{ trip_id: string }>('plan-trip', req as unknown as Record<string, unknown>);
  track('plan_created', { trip_id: out.trip_id });
  return out;
}

export async function updatePlan(tripId: string, plan: TripPlan) {
  const { error } = await supabase.from('trips').update({ plan }).eq('id', tripId);
  if (error) throw new Error(niceError(error));
}

export async function updateTrip(tripId: string, patch: Partial<Pick<Trip, 'title' | 'status' | 'start_date' | 'end_date' | 'travellers'>>) {
  const { error } = await supabase.from('trips').update(patch).eq('id', tripId);
  if (error) throw new Error(niceError(error));
}

/** A trip friends are asked about before there is a place or a date. */
export async function startTrip(t: { title: string; start_city: string; travellers: number; owner: string }): Promise<string> {
  const id = newId();
  const { error } = await supabase.from('trips').insert({ id, owner_id: t.owner, title: t.title, start_city: t.start_city, travellers: t.travellers, theme: 'plain', request: { start_city: t.start_city, travellers: t.travellers, who: 'friends', length: 'weekend' } });
  if (error) throw new Error(niceError(error));
  track('trip_started_without_plan', { travellers: t.travellers });
  return id;
}

export async function deleteTrip(tripId: string) {
  const { error } = await supabase.from('trips').delete().eq('id', tripId);
  if (error) throw new Error(niceError(error));
}

export async function loadTripBundle(tripId: string) {
  const [trip, members, bookings, expenses, settlements, messages, people, waiting] = await Promise.all([
    supabase.from('trips').select('*').eq('id', tripId).maybeSingle(),
    supabase.from('trip_members').select('trip_id,user_id,role,joined_at').eq('trip_id', tripId),
    supabase.from('bookings').select('*').eq('trip_id', tripId).order('sort').order('created_at'),
    supabase.from('expenses').select('*').eq('trip_id', tripId).order('created_at', { ascending: false }),
    supabase.from('settlements').select('*').eq('trip_id', tripId).order('created_at'),
    supabase.from('messages').select('*').eq('trip_id', tripId).order('created_at', { ascending: false }).limit(150),
    // Names of members and of anyone who has left but still shows in expenses or chat.
    supabase.rpc('trip_names', { p_trip: tripId }),
    // People added to split costs with before they joined (fails quietly if the table isn't there yet).
    supabase.from('trip_people').select('*').eq('trip_id', tripId).order('created_at'),
  ]);
  // Any of these failing means a weak signal: better the copy saved on the phone than a trip that looks half empty.
  const failed = [trip, members, bookings, expenses, settlements, messages].find((r) => r.error);
  if (failed) throw new Error(niceError(failed.error));
  const ids = (members.data ?? []).map((m) => m.user_id);
  let named = (Array.isArray(people.data) ? people.data : []) as { id: string; name: string | null }[];
  // Any member the names call missed (or if it failed): read their profiles directly.
  const missing = ids.filter((id) => !named.some((x) => x.id === id));
  if (missing.length) named = [...named, ...(((await supabase.from('profiles').select('id,name').in('id', missing)).data ?? []) as typeof named)];
  const nameOf = new Map(named.map((p) => [p.id, p.name ?? '']));
  return {
    trip: (trip.data ?? null) as Trip | null,
    members: (members.data ?? []).map((m) => ({ ...m, name: nameOf.get(m.user_id) || 'Guest' })) as Member[],
    /** People no longer in the trip, by id, so their expenses and messages keep a name. */
    former: Object.fromEntries(named.filter((p) => !ids.includes(p.id)).map((p) => [p.id, p.name ?? ''])) as Record<string, string>,
    bookings: (bookings.data ?? []) as Booking[],
    expenses: (expenses.data ?? []) as Expense[],
    settlements: (settlements.data ?? []) as Settlement[],
    messages: ((messages.data ?? []) as Message[]).reverse(),
    people: (waiting.data ?? []) as TripPerson[],
  };
}

// ---------- people who haven't joined yet ----------
export async function addTripPerson(tripId: string, name: string): Promise<TripPerson> {
  const { data, error } = await supabase.from('trip_people').insert({ trip_id: tripId, name: name.trim().slice(0, 40) }).select('*').single();
  if (error) throw new Error(niceError(error));
  track('person_added');
  return data as TripPerson;
}

export async function removeTripPerson(id: string) {
  const { error } = await supabase.from('trip_people').delete().eq('id', id);
  if (error) throw new Error(niceError(error));
}

/** "That's me": the costs split with this person move to the signed-in member. */
export async function claimTripPerson(id: string) {
  const { error } = await supabase.rpc('claim_trip_person', { p_person: id });
  if (error) throw new Error(niceError(error));
  track('person_claimed');
}

export async function setRole(tripId: string, userId: string, role: Member['role']) {
  const { error } = await supabase.from('trip_members').update({ role }).eq('trip_id', tripId).eq('user_id', userId);
  if (error) throw new Error(niceError(error));
  track('role_changed', { role });
}

export async function removeMember(tripId: string, userId: string) {
  const { error } = await supabase.from('trip_members').delete().eq('trip_id', tripId).eq('user_id', userId);
  if (error) throw new Error(niceError(error));
}

// ---------- invites ----------
export async function tripPreview(token: string) {
  const { data, error } = await supabase.rpc('trip_preview', { p_token: token });
  if (error) throw new Error(niceError(error));
  const rows = (Array.isArray(data) ? data : []) as { trip_id: string; title: string; destination: string | null; start_date: string | null; end_date: string | null; theme: string; owner_name: string | null; member_count: number }[];
  const row = rows[0];
  return row && row.trip_id && row.title ? row : null;
}

export async function joinTrip(token: string, name?: string): Promise<string> {
  const { data, error } = await supabase.rpc('join_trip', { p_token: token, p_name: name ?? null });
  if (error) throw new Error(niceError(error));
  track('trip_joined');
  return data as string;
}

// ---------- chat ----------
/** Sends a chat message and gives back the server's copy of it. On a weak signal it tries three times. */
export async function sendMessage(tripId: string, userId: string, body: string, privateTo?: string | null, id = newId()): Promise<Message> {
  for (let go = 1; ; go++) {
    const { data, error } = await supabase
      .from('messages')
      .insert({ id, trip_id: tripId, user_id: userId, kind: 'user', body, visible_to: privateTo ?? null })
      .select('*')
      .single();
    if (!error) return data as Message;
    // The id is taken: an earlier try did get there, and only the answer was lost.
    if (error.code === '23505') {
      const { data: there } = await supabase.from('messages').select('*').eq('id', id).maybeSingle();
      if (there) return there as Message;
    }
    if (go === 3 || !isOffline(error)) throw new Error(niceError(error));
    await new Promise((r) => setTimeout(r, 1500 * go));
  }
}

export async function postSystem(tripId: string, userId: string, body: string) {
  await supabase.from('messages').insert({ trip_id: tripId, user_id: userId, kind: 'system', body });
}

export async function askTrip(tripId: string, text: string, isPrivate: boolean) {
  track('ai_asked', { private: isPrivate, length: text.length });
  return fn<{ ok: boolean; landing?: 'applied' | 'suggested' | 'conflict' | null; replan?: Replan | null }>('trip-ai', { trip_id: tripId, text, private: isPrivate });
}

/** A new place or starting city asked for in Trip AI. */
export type Replan = { destination?: string; start_city?: string };

/** Plans an existing trip again for a new place, keeping its dates, people, budget and preferences. Can take a minute. */
export async function replanTrip(tripId: string, replan: Replan, messageId?: string) {
  track('trip_replanned', { from_suggestion: !!messageId });
  return fn<{ trip_id: string; op_id?: string }>('plan-trip', { replan_trip_id: tripId, ...replan, message_id: messageId });
}

/** Plans the trip so it fits what everyone answered in private. The server reads those answers; the app never sees them. */
export async function fitTrip(j: FitJob) {
  track('fit_planned', { first: !!j.start_date && !!j.destination, travellers: j.travellers });
  return fn<{ trip_id: string; op_id?: string; fits?: boolean }>('plan-trip', { replan_trip_id: j.trip_id, fit: true, destination: j.destination, start_city: j.start_city, start_date: j.start_date, end_date: j.end_date, travellers: j.travellers, wishes: j.wishes });
}

/** Moves the trip to new dates (planners only, nothing booked yet); the plan's days and travel move with it, with Undo in the chat. */
export async function setTripDates(tripId: string, start: string, end: string, pollId?: string) {
  track('trip_dates_set', { from_poll: !!pollId });
  const { data, error } = await supabase.rpc('move_trip_dates', { p_trip: tripId, p_start: start, p_end: end, p_poll: pollId ?? null });
  if (error) throw new Error(niceError(error));
  return data as { ok: boolean; changes?: string[] };
}

/** Applies a change Trip AI suggested (planners only). */
export async function applySuggestion(messageId: string) {
  track('proposal_applied', { v: 2 });
  return fn<{ ok: boolean; changes?: string[]; replan?: Replan; message_id?: string }>('trip-ai', { action: 'apply', message_id: messageId });
}

/** Asks the AI for more ways to get there or back, or more stays, and adds them to the plan. */
export async function moreOptions(tripId: string, which: 'there' | 'back' | 'stay', mode?: string | null) {
  track('more_options', { which, mode: mode ?? null });
  return fn<{ ok: boolean; added: number }>('trip-ai', { action: 'more', trip_id: tripId, which, mode: mode ?? undefined });
}

/** Undoes a change Trip AI made. */
export async function undoChange(opId: string) {
  track('proposal_undone', { v: 2 });
  return fn<{ ok: boolean }>('trip-ai', { action: 'undo', op_id: opId });
}

export async function updateProposal(messageId: string, payload: Message['payload']) {
  const { error } = await supabase.from('messages').update({ payload }).eq('id', messageId);
  if (error) throw new Error(niceError(error));
}

// ---------- bookings ----------
export async function updateBooking(id: string, patch: Partial<Booking>) {
  const { error } = await supabase.from('bookings').update(patch).eq('id', id);
  if (error) throw new Error(niceError(error));
}

export async function addBooking(b: Pick<Booking, 'trip_id' | 'kind' | 'title'> & Partial<Booking>) {
  const { data, error } = await supabase.from('bookings').insert(b).select('*').single();
  if (error) throw new Error(niceError(error));
  return data as Booking;
}

export async function readTicket(tripId: string, image: string, mime: string): Promise<TicketFields> {
  track('ticket_read_started');
  const out = await fn<{ fields: TicketFields }>('read-ticket', { trip_id: tripId, image, mime });
  track('ticket_read_done', { kind: out.fields?.kind });
  return out.fields;
}

/** What a bill photo says: total, shop and the kind of spend. */
export type ReceiptFields = { amount?: number; merchant?: string; title?: string; category?: Expense['category']; date?: string };
export async function readReceipt(tripId: string, image: string, mime: string): Promise<ReceiptFields> {
  track('receipt_read_started');
  const out = await fn<{ receipt: ReceiptFields }>('read-ticket', { trip_id: tripId, image, mime, mode: 'receipt' });
  track('receipt_read_done', { found: !!out.receipt?.amount, category: out.receipt?.category });
  return out.receipt;
}

// ---------- money ----------
export async function addExpense(e: Omit<Expense, 'id' | 'created_at' | 'created_by'>): Promise<Expense> {
  const { data, error } = await supabase.from('expenses').insert(e).select('*').single();
  if (error) throw new Error(niceError(error));
  track('expense_added', { category: e.category, people: e.split.length, amount_band: e.amount < 1000 ? '<1k' : e.amount < 5000 ? '1-5k' : '5k+' });
  return data as Expense;
}

export async function deleteExpense(id: string) {
  const { error } = await supabase.from('expenses').delete().eq('id', id);
  if (error) throw new Error(niceError(error));
}

export async function markPaid(tripId: string, from: string, to: string, amount: number): Promise<Settlement> {
  const { data, error } = await supabase.from('settlements').insert({ trip_id: tripId, from_user: from, to_user: to, amount }).select('*').single();
  if (error) throw new Error(niceError(error));
  track('payment_marked');
  return data as Settlement;
}

export async function undoPaid(id: string) {
  const { error } = await supabase.from('settlements').delete().eq('id', id);
  if (error) throw new Error(niceError(error));
}

// ---------- hotels (test bookings through liteAPI) ----------
let hotelsCheck: Promise<boolean> | null = null;
/** Whether live hotel search works (a liteAPI key is set and accepted). Asked once per visit. */
export function hotelsAvailable(): Promise<boolean> {
  hotelsCheck ??= fn<{ ok?: boolean }>('hotels', { action: 'status' })
    .then((r) => r?.ok === true)
    .catch(() => {
      // Only this time: a lost connection says nothing about the hotels.
      hotelsCheck = null;
      return false;
    });
  return hotelsCheck;
}

/** "kollanoor guest house" -> "Kollanoor Guest House"; names that already have capitals stay as they are. */
export function hotelName(s: string): string {
  const t = (s ?? '').trim().replace(/\s+/g, ' ');
  return t && t === t.toLowerCase() ? t.replace(/\b\p{L}/gu, (ch) => ch.toUpperCase()) : t;
}

/** "WiFi available" and "Free WiFi" are one thing: keep one of each, preferring the "Free …" wording. */
export function tidyFacilities(list: string[]): string[] {
  const key = (f: string) => f.toLowerCase().replace(/\b(free|available|on-?site|in all areas|service)\b/g, '').replace(/[^a-z]/g, '');
  const out = new Map<string, string>();
  for (const f of list) {
    const k = key(f) || f.toLowerCase();
    const had = out.get(k);
    if (!had || (/^free\b/i.test(f) && !/^free\b/i.test(had))) out.set(k, f);
  }
  return [...out.values()];
}

/** The hotel service sometimes stumbles for a second, or says "no rooms" for a place that has them: asks once more before believing it. */
async function askTwice<T>(ask: () => Promise<T>, good: (x: T) => boolean): Promise<T> {
  let first: T | null = null;
  try {
    first = await ask();
    if (good(first)) return first;
  } catch (e) {
    if (/switched on|signal|offline/i.test((e as Error).message)) throw e;
  }
  await new Promise((r) => setTimeout(r, 1200));
  return ask().catch((e) => {
    if (first) return first;
    throw e;
  });
}

// The room each hotel showed in the last search. If the hotel's own page comes back empty a moment later, that room is
// still offered: its price is checked again before anyone pays.
const listed = new Map<string, { at: number; room: RoomOffer }>();
const stayKey = (id: string, q: { checkin: string; checkout: string; adults: number }, rooms = 0) => [id, q.checkin, q.checkout, q.adults, rooms].join('|');

type HotelAsk = { query: string; checkin: string; checkout: string; adults: number; rooms?: number; lat?: number; lon?: number };
/** Fewer places than this, and the first answer isn't believed. */
const THIN = 6;

/**
 * Hotels with rooms and prices. The hotel service sometimes names one or two places for a town that has a dozen: after such
 * a thin answer it is asked again, up to twice, and what it adds is joined to the list. `onSome` gets the list so far.
 */
export async function searchHotels(q: HotelAsk, onSome?: (some: HotelSearch) => void): Promise<HotelSearch> {
  const t0 = Date.now();
  const ask = () => fn<HotelSearch>('hotels', { action: 'search', ...q });
  let out = await askTwice(ask, (x) => x.hotels.length > 0);
  const first = out.hotels.length;
  for (const wait of [1200, 3500]) {
    if (!out.hotels.length || out.hotels.length >= THIN) break;
    onSome?.(remember(out, q));
    await new Promise((r) => setTimeout(r, wait));
    const next = await ask().catch(() => null);
    if (next) out = joined(out, next);
  }
  track('hotels_searched', { results: out.hotels.length, first, ms: Date.now() - t0, mode: out.mode });
  return remember(out, q);
}

/** The newer prices, and the places only the older answer had. Prices for another number of rooms can't stand in one list. */
function joined(old: HotelSearch, next: HotelSearch): HotelSearch {
  if (next.occupancies.length !== old.occupancies.length) return next.hotels.length > old.hotels.length ? next : old;
  const have = new Set(next.hotels.map((h) => h.id));
  return { ...next, wide: next.wide || old.wide, hotels: [...next.hotels, ...old.hotels.filter((h) => !have.has(h.id))] };
}

/** Keeps the room each hotel showed (see `listed`), and tidies the names. */
function remember(out: HotelSearch, q: HotelAsk): HotelSearch {
  // Another search may have finished meanwhile: only what is too old to offer goes.
  for (const [k, v] of listed) if (Date.now() - v.at > 20 * 60_000) listed.delete(k);
  for (const h of out.hotels) listed.set(stayKey(h.id, q, out.occupancies.length), { at: Date.now(), room: { offerId: h.offerId, name: h.roomName || 'Room', board: h.board, total: h.total, perNight: h.perNight, currency: h.currency, refundable: h.refundable, cancelBy: null, photos: [] } });
  return { ...out, hotels: out.hotels.map((h) => ({ ...h, name: hotelName(h.name) })) };
}

export async function hotelDetails(q: { hotelId: string; checkin: string; checkout: string; adults: number; rooms?: number }): Promise<HotelDetails> {
  const out = await askTwice(
    () => fn<HotelDetails>('hotels', { action: 'details', ...q }),
    (x) => x.rooms.length > 0,
  );
  const seen = out.rooms.length ? undefined : listed.get(stayKey(q.hotelId, q, q.rooms));
  const rooms = seen && Date.now() - seen.at < 20 * 60_000 ? [seen.room] : out.rooms;
  return { ...out, rooms, hotel: { ...out.hotel, name: hotelName(out.hotel.name), facilities: tidyFacilities(out.hotel.facilities ?? []) } };
}

export async function prebookHotel(offerId: string): Promise<Prebook> {
  return fn<Prebook>('hotels', { action: 'prebook', offerId });
}

export async function bookHotel(b: { prebookId: string; transactionId: string; rooms: number; reference?: string; holder: { firstName: string; lastName: string; email: string; phone: string } }): Promise<HotelBooking> {
  return fn<HotelBooking>('hotels', { action: 'book', ...b });
}

// ---------- app settings kept in the database ----------
let config: Record<string, string> | null = null;
export type FeedbackCategory = 'bug' | 'idea' | 'ai' | 'confusing' | 'praise';

/** Saves a note from the person, with what they were looking at. Goes to the database, so it arrives even with analytics off. */
export async function sendFeedback(
  body: string,
  screen: string,
  more: { category?: FeedbackCategory; rating?: number; trip_id?: string | null; context?: Record<string, unknown> } = {},
) {
  const context: Record<string, unknown> = { ...(more.context ?? {}), app_version: APP_VERSION };
  if (typeof window !== 'undefined' && typeof navigator !== 'undefined') {
    context.viewport = `${window.innerWidth}x${window.innerHeight}`;
    context.user_agent = navigator.userAgent.slice(0, 200);
    context.path = window.location?.pathname;
  }
  const { error } = await supabase.from('feedback').insert({
    body: body.trim().slice(0, 2000),
    screen,
    category: more.category ?? null,
    rating: more.rating ?? null,
    trip_id: more.trip_id ?? null,
    context,
  });
  if (error) throw new Error(niceError(error));
}

export async function appConfig(): Promise<Record<string, string>> {
  if (config) return config;
  const { data } = await supabase.from('app_config').select('key, value');
  config = Object.fromEntries((data ?? []).map((r: { key: string; value: string }) => [r.key, r.value]));
  return config;
}
