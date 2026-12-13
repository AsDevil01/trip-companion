// The packing list's brains: a starter list made from the trip itself (place, weather, how you travel, what you do),
// tickets and ID made from the bookings, who still has to pack what, and one hook every screen shares.
import { useCallback, useEffect, useState } from 'react';

import { addPacking, type PackingCheck, type PackingItem, packingList } from './extras';
import { addDays, isoDay, nightsBetween } from './format';
import { isOffline, savedPacking, savePacking } from './offline';
import { supabase } from './supabase';
import type { Booking, Trip } from './types';

export type Row = { title: string; category: string; shared: boolean; source?: string };

export const CATS: { value: string; label: string }[] = [
  { value: 'documents', label: 'Documents and tickets' },
  { value: 'clothes', label: 'Clothes' },
  { value: 'toiletries', label: 'Toiletries' },
  { value: 'health', label: 'Health' },
  { value: 'gadgets', label: 'Gadgets' },
  { value: 'other', label: 'Other' },
];

const BASE: Row[] = [
  { title: 'Phone charger', category: 'gadgets', shared: false },
  { title: 'Power bank', category: 'gadgets', shared: false },
  { title: 'Toothbrush and paste', category: 'toiletries', shared: false },
  { title: 'Sunscreen', category: 'toiletries', shared: true },
  { title: 'Regular medicines', category: 'health', shared: false },
  { title: 'First-aid kit', category: 'health', shared: true },
  { title: 'Comfortable walking shoes', category: 'clothes', shared: false },
  { title: 'Water bottle', category: 'other', shared: false },
];
const BY_THEME: Record<string, Row[]> = {
  beach: [
    { title: 'Swimwear', category: 'clothes', shared: false },
    { title: 'Flip-flops', category: 'clothes', shared: false },
    { title: 'Sunglasses and cap', category: 'clothes', shared: false },
  ],
  hills: [
    { title: 'Warm jacket or fleece', category: 'clothes', shared: false },
    { title: 'Motion-sickness tablets', category: 'health', shared: true },
    { title: 'Mosquito repellent', category: 'health', shared: true },
  ],
  snow: [
    { title: 'Thermal inners', category: 'clothes', shared: false },
    { title: 'Heavy jacket, gloves and cap', category: 'clothes', shared: false },
    { title: 'Lip balm and moisturiser', category: 'toiletries', shared: false },
    { title: 'Motion-sickness tablets', category: 'health', shared: true },
  ],
  backwaters: [
    { title: 'Light cotton clothes', category: 'clothes', shared: false },
    { title: 'Mosquito repellent', category: 'health', shared: true },
  ],
  desert: [
    { title: 'Scarf for sun and dust', category: 'clothes', shared: false },
    { title: 'Sunglasses and cap', category: 'clothes', shared: false },
    { title: 'Warm layer for nights', category: 'clothes', shared: false },
  ],
  heritage: [{ title: 'Hat or cap', category: 'clothes', shared: false }],
  city: [{ title: 'Day bag', category: 'other', shared: false }],
};

const TICKET_KINDS = new Set(['bus', 'train', 'flight']);

/** Tickets and ID the trip needs, made from its bookings. Each has a source so it's only added once. */
export function docsFor(bookings: Booking[], trip: Trip): Row[] {
  const live = bookings.filter((b) => b.status !== 'not_needed');
  const rows: Row[] = live
    .filter((b) => TICKET_KINDS.has(b.kind))
    .map((b) => ({ title: `Ticket: ${b.title}`.slice(0, 80), category: 'documents', shared: false, source: `ticket:${b.id}` }));
  const modes = new Set([...live.map((b) => b.kind), ...(trip.plan?.getting_there ?? []).filter((o) => o.best).map((o) => o.mode as string)]);
  if (modes.has('flight')) rows.push({ title: 'Government photo ID for the airport', category: 'documents', shared: false, source: 'id:flight' });
  else rows.push({ title: 'Photo ID (Aadhaar, licence or passport)', category: 'documents', shared: false, source: 'id' });
  if (modes.has('drive')) rows.push({ title: 'Driving licence and car papers (RC, insurance, PUC)', category: 'documents', shared: true, source: 'car-papers' });
  if (live.some((b) => b.kind === 'insurance')) rows.push({ title: 'Travel insurance details', category: 'documents', shared: false, source: 'insurance' });
  return rows;
}

/** A starter list for this trip, without waiting for the AI. */
export function starterFor(trip: Trip, bookings: Booking[], weather?: { max: number; min: number; rain: number }[] | null): Row[] {
  const rows: Row[] = [...docsFor(bookings, trip), ...BASE, ...(BY_THEME[trip.theme] ?? [])];
  const days = Math.max(1, nightsBetween(trip.start_date, trip.end_date) + 1);
  rows.push({ title: days === 1 ? 'A change of clothes' : `${days} sets of day clothes`, category: 'clothes', shared: false });
  if (days >= 2) rows.push({ title: 'Nightwear', category: 'clothes', shared: false });

  const legs = [...(trip.plan?.getting_there ?? []), ...(trip.plan?.getting_back ?? [])].filter((o) => o.best);
  const overnight = legs.some((o) => (o.mode === 'bus' || o.mode === 'train') && /PM/i.test(o.depart) && /AM/i.test(o.arrive));
  if (overnight) rows.push({ title: 'Neck pillow, eye mask and earphones', category: 'other', shared: false }, { title: 'Light shawl for the AC', category: 'clothes', shared: false });
  if (legs.some((o) => o.mode === 'drive' || o.mode === 'cab') || bookings.some((b) => b.kind === 'drive')) rows.push({ title: 'Snacks and water for the road', category: 'other', shared: true });
  if (trip.travellers >= 3) rows.push({ title: 'Extension board for chargers', category: 'gadgets', shared: true });

  const words = (trip.plan?.days ?? []).flatMap((d) => d.items.map((i) => `${i.title} ${i.place ?? ''}`)).join(' ').toLowerCase();
  if (/trek|hike|waterfall|falls|peak|trail/.test(words)) rows.push({ title: 'Shoes with good grip', category: 'clothes', shared: false }, { title: 'Small backpack', category: 'other', shared: false });
  if (/temple|monastery|church|mosque|dargah|gurudwara/.test(words)) rows.push({ title: 'Clothes that cover shoulders and knees', category: 'clothes', shared: false });
  if (/beach|swim|pool|rafting|kayak/.test(words) && trip.theme !== 'beach') rows.push({ title: 'Swimwear and a quick-dry towel', category: 'clothes', shared: false });

  if (weather?.length) {
    if (weather.some((d) => d.rain >= 2)) rows.push({ title: 'Umbrella or rain jacket', category: 'clothes', shared: false });
    if (Math.min(...weather.map((d) => d.min)) <= 15 && !BY_THEME[trip.theme]?.some((r) => /jacket|thermal|warm/i.test(r.title))) rows.push({ title: 'Warm layer for the evenings', category: 'clothes', shared: false });
  }
  return dedupe(rows);
}

/** Drops rows already on the list (same source, or same name). */
export function dedupe(rows: Row[], have: PackingItem[] = []): Row[] {
  const names = new Set(have.map((i) => i.title.toLowerCase()));
  const sources = new Set(have.map((i) => i.source).filter(Boolean));
  return rows.filter((r) => {
    const k = r.title.toLowerCase();
    if (names.has(k) || (r.source && sources.has(r.source))) return false;
    names.add(k);
    if (r.source) sources.add(r.source);
    return true;
  });
}

/** Adds rows, quietly skipping any that someone else added a moment ago. */
export async function addRows(tripId: string, me: string, rows: Row[], have: PackingItem[]) {
  const fresh = dedupe(rows, have);
  if (!fresh.length) return 0;
  try {
    await addPacking(tripId, me, fresh);
    return fresh.length;
  } catch (e) {
    if (!/Already on the list/.test((e as Error).message)) throw e;
    // Someone else added the same tickets at the same time: add the rest one by one.
    let n = 0;
    for (const r of fresh) {
      try {
        await addPacking(tripId, me, [r]);
        n++;
      } catch {
        // already there
      }
    }
    return n;
  }
}

export type Checked = Map<string, Set<string>>;
export const checkedMap = (checks: PackingCheck[]): Checked => {
  const m: Checked = new Map();
  for (const x of checks) {
    if (!m.has(x.item_id)) m.set(x.item_id, new Set());
    m.get(x.item_id)!.add(x.user_id);
  }
  return m;
};

/** Is this item on my list? Things everyone brings, and group things I'm bringing. */
export const isMine = (it: PackingItem, me: string, solo = false) => solo || !it.shared || it.bring_by === me;
/** Packed: by me for my own things; by whoever brings it for group things. */
export function isPacked(it: PackingItem, ck: Checked, me: string): boolean {
  const who = ck.get(it.id);
  if (!who) return false;
  if (!it.shared) return who.has(me);
  return it.bring_by ? who.has(it.bring_by) : who.size > 0;
}

export type PackStats = { mine: number; mineDone: number; groupOpen: number; groupTotal: number; docsLeft: number; total: number };
export function packStats(items: PackingItem[], checks: PackingCheck[], me: string, solo = false): PackStats {
  const ck = checkedMap(checks);
  const mine = items.filter((i) => isMine(i, me, solo));
  const group = items.filter((i) => i.shared);
  return {
    mine: mine.length,
    mineDone: mine.filter((i) => isPacked(i, ck, me)).length,
    groupOpen: solo ? 0 : group.filter((i) => !i.bring_by).length,
    groupTotal: group.length,
    docsLeft: mine.filter((i) => i.category === 'documents' && !isPacked(i, ck, me)).length,
    total: items.length,
  };
}

/** Days until you leave (0 = today), or null with no dates or once the trip has started. */
export function daysToGo(trip: Trip, leaveDate?: string | null, today = isoDay(new Date())): number | null {
  const start = leaveDate ?? trip.start_date;
  if (!start || start < today) return null;
  let n = 0;
  for (let d = today; d < start && n < 400; d = addDays(d, 1)) n++;
  return n;
}

type State = { items: PackingItem[] | null; checks: PackingCheck[]; savedAt: string | null };

/** The trip's list, kept live, and saved on the device so it opens without signal. */
export function usePacking(tripId?: string | null) {
  const [s, setS] = useState<State>({ items: null, checks: [], savedAt: null });
  const load = useCallback(async () => {
    if (!tripId) return;
    try {
      const r = await packingList(tripId);
      setS({ items: r.items, checks: r.checks, savedAt: null });
      savePacking(tripId, r);
    } catch (e) {
      const saved = isOffline(e) ? await savedPacking<{ items: PackingItem[]; checks: PackingCheck[] }>(tripId) : null;
      if (saved) setS({ items: saved.data.items, checks: saved.data.checks, savedAt: saved.at });
      else setS((x) => ({ ...x, items: x.items ?? [] }));
      if (!saved && !isOffline(e)) throw e;
    }
  }, [tripId]);

  useEffect(() => {
    if (!tripId) return;
    const first = setTimeout(() => load().catch(() => {}), 0);
    const again = () => load().catch(() => {});
    const ch = supabase
      .channel(`packing-${tripId}-${Math.random().toString(36).slice(2, 7)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'packing_items', filter: `trip_id=eq.${tripId}` }, again)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'packing_checks', filter: `trip_id=eq.${tripId}` }, again)
      .subscribe();
    if (typeof window !== 'undefined') window.addEventListener?.('online', again);
    return () => {
      clearTimeout(first);
      supabase.removeChannel(ch);
      if (typeof window !== 'undefined') window.removeEventListener?.('online', again);
    };
  }, [tripId, load]);

  const setChecks = useCallback((f: (c: PackingCheck[]) => PackingCheck[]) => setS((x) => ({ ...x, checks: f(x.checks) })), []);
  const setItems = useCallback((f: (c: PackingItem[]) => PackingItem[]) => setS((x) => ({ ...x, items: f(x.items ?? []) })), []);
  return { ...s, load, setChecks, setItems };
}
