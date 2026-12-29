// Getting everyone to say yes. The count and the deadline are open to the group. Each person's answers (which dates work,
// the most they can spend, what they won't do) are read back only by that person; the server says whether the trip fits
// everyone, and never whose answer it was.
import { useCallback, useEffect, useState } from 'react';

import { track } from './analytics';
import type { DateChoice } from './dates';
import { addDays, compactRange, inr, isoDay } from './format';
import { onReturn } from './offline';
import { niceError, supabase } from './supabase';
import type { Trip } from './types';
import { whereIs } from './world/where';

export type Window = { start: string; end: string; label?: string };
export type Go = { trip_id: string; need: number; by: string; state: 'asking' | 'on' | 'off'; windows: Window[]; started_by: string | null; decided_at: string | null };
export type Yes = { user_id: string; yes: boolean; at: string };
export type Wont = 'night' | 'flight' | 'long' | 'early' | 'trek' | 'cold' | 'crowd' | 'party' | 'share';
export type Answers = { max_budget: number | null; no_limit: boolean; free: string[]; dates_ok: boolean | null; dates_for: string | null; wont: Wont[]; note: string | null };
/** What the server says about everyone's answers together. */
export type Fit = {
  people: number;
  answered: number;
  waiting: string[];
  /** How many have to answer before anything is said. */
  need?: number;
  ready: boolean;
  budget: 'fits' | 'over' | 'open' | null;
  dates: 'all' | 'some' | null;
  windows: { key: string; free: number }[] | null;
  clash: string[];
};
/** One of the three trips that fit, as it is put to the vote. */
export type FitPick = { place: string; state: string; theme: string; start: string; end: string; label: string | null; free: number; of: number; days: number; cost: number; ride: string; why: string };

export const EMPTY_ANSWERS: Answers = { max_budget: null, no_limit: false, free: [], dates_ok: null, dates_for: null, wont: [], note: null };

export const WONT: { value: Wont; label: string }[] = [
  { value: 'night', label: 'Overnight buses' },
  { value: 'flight', label: 'Flying' },
  { value: 'long', label: 'Over 6 hours on the road' },
  { value: 'early', label: 'Starting before 7 AM' },
  { value: 'trek', label: 'Treks' },
  { value: 'cold', label: 'Cold places' },
  { value: 'crowd', label: 'Big crowds' },
  { value: 'party', label: 'Loud parties' },
  { value: 'share', label: 'Sharing a room' },
];

export const windowKey = (w: { start: string; end: string }) => `${w.start}/${w.end}`;

/** Whether this person's part is done: a budget, and dates (the trip's own, or the ones on offer). Same rule as the server. */
export function isAnswered(a: Answers | null | undefined, trip: Pick<Trip, 'start_date' | 'end_date'>, windows: Window[]): boolean {
  if (!a || !(a.no_limit || a.max_budget != null)) return false;
  if (trip.start_date && trip.end_date) return datesOk(a, trip, windows) != null;
  return !windows.length || a.free.length > 0 || a.dates_ok === false;
}

/** Whether the trip's dates work for them: what they said about these dates, or whether they ticked a range that holds them. */
export function datesOk(a: Answers, trip: Pick<Trip, 'start_date' | 'end_date'>, windows: Window[]): boolean | null {
  const [start, end] = [trip.start_date, trip.end_date];
  if (!start || !end) return null;
  if (a.dates_for === `${start}/${end}` && a.dates_ok != null) return a.dates_ok;
  if (a.free.some((k) => k.slice(0, 10) <= start && k.slice(11) >= end)) return true;
  return windows.some((w) => w.start <= start && w.end >= end) && (a.free.length > 0 || a.dates_ok === false) ? false : null;
}

type State = { go: Go | null; yes: Yes[]; mine: Answers | null };
// The last answer for each trip, so going back and forth between screens doesn't flicker.
const last = new Map<string, State>();

export async function loadGo(tripId: string, me: string): Promise<State> {
  const [go, yes, mine] = await Promise.all([
    supabase.from('trip_go').select('trip_id,need,by,state,windows,started_by,decided_at').eq('trip_id', tripId).maybeSingle(),
    supabase.from('trip_yes').select('user_id,yes,at').eq('trip_id', tripId),
    me ? supabase.from('trip_answers').select('max_budget,no_limit,free,dates_ok,dates_for,wont,note').eq('trip_id', tripId).eq('user_id', me).maybeSingle() : Promise.resolve({ data: null, error: null }),
  ]);
  const bad = go.error ?? yes.error;
  if (bad) throw new Error(niceError(bad));
  const state = { go: (go.data ?? null) as Go | null, yes: (yes.data ?? []) as Yes[], mine: (mine.data ?? null) as Answers | null };
  last.set(tripId, state);
  return state;
}

/** The yes count, the deadline and this person's own answers. `version` changes when the chat says something about them. */
export function useGo(tripId: string | undefined, me: string, version = '') {
  const [state, setState] = useState<State | null>(() => (tripId ? (last.get(tripId) ?? null) : null));
  const reload = useCallback(async () => {
    if (!tripId) return;
    await loadGo(tripId, me)
      .then(setState)
      .catch(() => {});
  }, [tripId, me]);
  useEffect(() => {
    reload();
  }, [reload, version]);
  useEffect(() => onReturn(reload), [reload]);
  return { go: state?.go ?? null, yes: state?.yes ?? [], mine: state?.mine ?? null, ready: !!state, reload };
}

/** Messages that move the yes count, so the card knows when to look again. */
export const goVersion = (messages: { kind: string; payload: unknown; created_at: string }[]) => {
  const mine = messages.filter((m) => m.kind === 'system' && ['go', 'yes'].includes(String((m.payload as { type?: string } | null)?.type)));
  return `${mine.length}:${mine[mine.length - 1]?.created_at ?? ''}`;
};

async function rpc<T = void>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(niceError(error));
  return data as T;
}

export async function askGroup(tripId: string, need: number, by: Date, windows?: Window[]) {
  await rpc('ask_group', { p_trip: tripId, p_need: need, p_by: by.toISOString(), p_windows: windows ?? null });
  track('group_asked', { need, hours: Math.round((by.getTime() - Date.now()) / 3600_000), windows: windows?.length ?? 0 });
}

export async function sayYes(tripId: string, yes: boolean): Promise<Go['state']> {
  const state = await rpc<Go['state']>('say_yes', { p_trip: tripId, p_yes: yes });
  track('group_yes', { yes, state });
  return state;
}

export async function decideGo(tripId: string, what: 'extend' | 'anyway' | 'off', by?: Date) {
  await rpc('decide_go', { p_trip: tripId, p_do: what, p_by: by?.toISOString() ?? null });
  track('group_decided', { what });
}

export async function saveAnswers(tripId: string, a: Answers) {
  await rpc('save_answers', { p_trip: tripId, p_answers: a });
  // Only that something was answered, never what.
  track('private_answers_saved', { budget: a.no_limit || a.max_budget != null, dates: a.dates_ok != null || a.free.length > 0, wont: a.wont.length > 0, note: !!a.note });
}

/** What an invite says before you join. Null when nobody is counting. */
export async function previewGo(token: string): Promise<{ need: number; by: string; state: Go['state']; yes: number; windows: Window[]; planned: boolean } | null> {
  const { data } = await supabase.rpc('trip_preview_go', { p_token: token });
  const row = (Array.isArray(data) ? data[0] : null) as { need: number; by: string; state: Go['state']; yes: number; windows: Window[]; planned: boolean } | null;
  return row ?? null;
}

async function fit<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('fit', { body });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const said = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
    throw new Error(said?.message ?? niceError(error));
  }
  return data as T;
}

export const fitStatus = (tripId: string) => fit<Fit>({ action: 'status', trip_id: tripId });
/** Asks for three trips that fit everyone. They come back as a vote in the chat. */
export async function findTrips(tripId: string, from: [number, number] | null, wish: string) {
  const r = await fit<{ ok: boolean; reason?: 'dates' | 'budget' | 'wont'; message_id?: string; picks?: FitPick[] }>({ action: 'find', trip_id: tripId, from, wish });
  track('fit_found', { ok: r.ok, reason: r.reason ?? null, places: (r.picks ?? []).map((p) => p.place) });
  return r;
}

// ---------- deadlines ----------
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Nine in the evening, when people are looking at their phones, so many days from now. */
const nineIn = (days: number, now: Date) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 21, 0, 0);

/** Deadlines to choose from: tomorrow, in three days, in a week. Never past the evening before the trip. */
export function deadlines(before?: string | null, now = new Date()): { at: Date; label: string }[] {
  const days = [1, 3, 7];
  const limit = before ? new Date(`${addDays(before, -1)}T21:00:00`).getTime() : Infinity;
  const out = days.map((d) => nineIn(d, now)).filter((d) => d.getTime() <= limit);
  return (out.length ? out : [new Date(Math.max(now.getTime() + 2 * 3600_000, Math.min(limit, now.getTime() + 6 * 3600_000)))]).map((at) => ({ at, label: dayName(at, now) }));
}

/** "Tomorrow", "Thu 31 Dec". */
export function dayName(d: Date, now = new Date()): string {
  const gap = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000);
  return gap === 0 ? 'Today' : gap === 1 ? 'Tomorrow' : gap === -1 ? 'Yesterday' : `${DAY[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`;
}
export const timeName = (d: Date) => `${d.getHours() % 12 || 12}${d.getMinutes() ? `:${String(d.getMinutes()).padStart(2, '0')}` : ''} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
/** "Thu 31 Dec, 9 PM", always with the date: it's read in a message, maybe tomorrow. */
export const byText = (d: Date) => `${DAY[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}, ${timeName(d)}`;

/** "3 days left", "5 hours left". Null once time is up. */
export function leftText(by: string, now = Date.now()): string | null {
  const ms = Date.parse(by) - now;
  if (ms <= 0) return null;
  const h = ms / 3600_000;
  if (h >= 36) return `${Math.round(h / 24)} days left`;
  if (h >= 1.5) return `${Math.round(h)} hours left`;
  return ms > 75 * 60_000 ? '1 hour left' : `${Math.max(1, Math.round(ms / 60_000))} min left`;
}

/** What goes out on WhatsApp. */
export function askText(o: { trip: Pick<Trip, 'title' | 'destination' | 'theme' | 'start_date' | 'end_date' | 'plan'>; need: number; by: Date; each?: number | null; link: string }): string {
  const { trip: t } = o;
  const terms = `It’s on if ${o.need} of us say yes by ${byText(o.by)}.`;
  if (!t.plan) return `Let’s go somewhere together. ${terms} Say yes, tick the weekends you can make and set your budget. Nobody sees your answers, it just finds a trip that fits all of us: ${o.link}`;
  const place = t.destination ? whereIs(t.destination, t.theme, t.title).say : t.title;
  const what = [place, compactRange(t.start_date, t.end_date), o.each ? `about ${inr(o.each)} each` : null].filter(Boolean).join(', ');
  return `${what}. ${terms} Say yes, then set your dates and budget in private. Nobody sees your answers, only whether the trip fits all of us: ${o.link}`;
}

/** The ranges to put on offer first: long weekends and the next few weekends, leaving time to answer and to book. */
export function firstWindows(all: DateChoice[], today = isoDay(new Date())): string[] {
  const ahead = all.filter((w) => w.start >= addDays(today, 10));
  const long = ahead.filter((w) => w.note).slice(0, 2);
  // A plain weekend inside a long one would be the same days twice.
  const plain = ahead.filter((w) => !w.note && !long.some((l) => l.start <= w.end && l.end >= w.start)).slice(0, 4);
  return [...long, ...plain].sort((a, b) => a.start.localeCompare(b.start)).map(windowKey);
}

/** The steps of the budget slider: small at first, larger further up. */
export const SPENDS = [2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 7500, 8000, 9000, 10000, 11000, 12000, 13500, 15000, 17500, 20000, 25000, 30000, 35000, 40000, 50000, 60000, 80000, 100000];
