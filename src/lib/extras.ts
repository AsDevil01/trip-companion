// Map positions, weather, calendar export, packing list and polls for a trip.
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { addDays, isoDay } from './format';
import { supabase } from './supabase';
import type { Trip } from './types';

async function invoke<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    let msg = error.message;
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      try {
        msg = (await ctx.json())?.message ?? msg;
      } catch {
        // keep the generic message
      }
    }
    throw new Error(msg);
  }
  return data as T;
}

// ---------- map ----------
/** exact: the spot is from OpenStreetMap; otherwise it is the AI's estimate. */
export type MapPoint = { name: string; day: number; lat: number; lon: number; exact?: boolean };
/** The drive from one stop of a day to the next, along real roads. */
export type RoadLeg = { day: number; from: [number, number]; to: [number, number]; /** Longitude first, the way maps want it. */ line: [number, number][]; km: number; mins: number; walk?: boolean };
export type TripGeo = { centre: { name: string; lat: number; lon: number } | null; points: MapPoint[]; pending: number; roads?: RoadLeg[] };

const geoCache = new Map<string, TripGeo>();
/** Where the trip's places are. The server looks each place up once and remembers it. */
export async function tripGeo(tripId: string, fresh = false): Promise<TripGeo> {
  if (!fresh && geoCache.has(tripId)) return geoCache.get(tripId)!;
  const g = await invoke<TripGeo>('geocode', { trip_id: tripId });
  geoCache.set(tripId, g);
  return g;
}

// ---------- weather (Open-Meteo: free, no key) ----------
export type DayWeather = { date: string; max: number; min: number; rain: number; code: number };
/** `date` is always a day of this trip, also when the numbers are from the same dates last year. */
export type TripWeather = { days: DayWeather[]; kind: 'forecast' | 'last-year' };

const wcache = new Map<string, TripWeather | null>();
/** The forecast when the trip is within about two weeks, otherwise what the same dates were like last year. */
export async function tripWeather(lat: number, lon: number, start: string, end: string): Promise<TripWeather | null> {
  const key = `${lat},${lon},${start},${end}`;
  if (wcache.has(key)) return wcache.get(key)!;
  const today = isoDay(new Date());
  const last = end > addDays(start, 9) ? addDays(start, 9) : end;
  const daily = 'temperature_2m_max,temperature_2m_min,precipitation_sum,weather_code';
  let kind: TripWeather['kind'] = 'forecast';
  let url: string;
  if (start <= addDays(today, 14) && last >= today) {
    url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=${daily}&timezone=Asia%2FKolkata&start_date=${start < today ? today : start}&end_date=${last > addDays(today, 15) ? addDays(today, 15) : last}`;
  } else {
    kind = 'last-year';
    const y = (s: string) => `${Number(s.slice(0, 4)) - 1}${s.slice(4).replace('-02-29', '-02-28')}`;
    const ly = (s: string) => (start >= today ? y(s) : s);
    url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&daily=${daily}&timezone=Asia%2FKolkata&start_date=${ly(start)}&end_date=${ly(last)}`;
  }
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    const d = j.daily ?? {};
    const days: DayWeather[] = (d.time ?? []).map((t: string, i: number) => ({
      date: kind === 'last-year' ? addDays(start, i) : t,
      max: Math.round(d.temperature_2m_max?.[i] ?? 0),
      min: Math.round(d.temperature_2m_min?.[i] ?? 0),
      rain: Math.round((d.precipitation_sum?.[i] ?? 0) * 10) / 10,
      code: d.weather_code?.[i] ?? 0,
    }));
    const out = days.length ? { days, kind } : null;
    wcache.set(key, out);
    return out;
  } catch {
    wcache.set(key, null);
    return null;
  }
}

/** WMO weather code → a short word and an icon. */
export function weatherLabel(code: number): { label: string; icon: 'sun' | 'cloud' | 'rain' | 'storm' | 'snow' | 'fog' } {
  if (code === 0) return { label: 'Clear', icon: 'sun' };
  if (code <= 2) return { label: 'Partly cloudy', icon: 'cloud' };
  if (code === 3) return { label: 'Cloudy', icon: 'cloud' };
  if (code === 45 || code === 48) return { label: 'Fog', icon: 'fog' };
  if (code >= 95) return { label: 'Thunderstorms', icon: 'storm' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: 'Snow', icon: 'snow' };
  if (code >= 51) return { label: code >= 63 && code < 70 ? 'Heavy rain' : 'Rain', icon: 'rain' };
  return { label: 'Fair', icon: 'cloud' };
}

/** One trip day's weather in a few words: "28° and sunny." or "Around 28° on this date last year." */
export function useDayWeather(centre: { lat: number; lon: number } | null, start?: string | null, end?: string | null, date?: string): string | null {
  const [w, setW] = useState<TripWeather | null>(null);
  const lat = centre?.lat;
  const lon = centre?.lon;
  useEffect(() => {
    if (lat == null || lon == null || !start || !end) return;
    let live = true;
    tripWeather(lat, lon, start, end).then((x) => live && setW(x));
    return () => {
      live = false;
    };
  }, [lat, lon, start, end]);
  const d = w?.days.find((x) => x.date === date);
  if (!d || !w) return null;
  const wet = d.rain >= 2;
  if (w.kind === 'forecast') return `${d.max}°, ${wet ? 'rain likely' : weatherLabel(d.code).label.toLowerCase()}.`;
  return `Around ${d.max}° by day and ${d.min}° at night on this date last year${wet ? ', with rain' : ''}.`;
}

// ---------- calendar ----------
const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const minutesOf = (t?: string) => {
  const m = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(t ?? '');
  if (!m) return null;
  let h = Number(m[1]);
  if (m[3]) h = (h % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0);
  return h > 23 ? null : h * 60 + Number(m[2] ?? 0);
};
const stamp = (date: string, mins: number) => `${date.replace(/-/g, '')}T${String(Math.floor(mins / 60)).padStart(2, '0')}${String(mins % 60).padStart(2, '0')}00`;

/** The whole trip as a calendar file: one all-day event for the trip, plus each timed plan item. */
export function tripCalendar(trip: Trip, link: string): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Trip Companion//EN', 'CALSCALE:GREGORIAN', 'X-WR-TIMEZONE:Asia/Kolkata'];
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  if (trip.start_date && trip.end_date) {
    lines.push('BEGIN:VEVENT', `UID:${trip.id}@trip-companion`, `DTSTAMP:${now}`, `DTSTART;VALUE=DATE:${trip.start_date.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${addDays(trip.end_date, 1).replace(/-/g, '')}`, `SUMMARY:${icsText(trip.title)}`, `DESCRIPTION:${icsText(`Plan, bookings and chat: ${link}`)}`, 'END:VEVENT');
  }
  (trip.plan?.days ?? []).forEach((d, di) =>
    d.items.forEach((it, ii) => {
      const m = minutesOf(it.time);
      if (m == null || !d.date) return;
      const dur = /(\d+(?:\.\d+)?)\s*h/i.exec(it.duration ?? '');
      const mins = Math.min(600, Math.max(30, dur ? Math.round(Number(dur[1]) * 60) : 60));
      const endM = Math.min(23 * 60 + 59, m + mins);
      lines.push(
        'BEGIN:VEVENT',
        `UID:${trip.id}-${di}-${ii}@trip-companion`,
        `DTSTAMP:${now}`,
        `DTSTART;TZID=Asia/Kolkata:${stamp(d.date, m)}`,
        `DTEND;TZID=Asia/Kolkata:${stamp(d.date, endM)}`,
        `SUMMARY:${icsText(it.title)}`,
        ...(it.place ? [`LOCATION:${icsText(it.place)}`] : []),
        ...(it.note ? [`DESCRIPTION:${icsText(it.note)}`] : []),
        'END:VEVENT',
      );
    }),
  );
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

/** Saves the calendar file (web). Phones open it in their calendar app. */
export function downloadCalendar(trip: Trip, link: string): boolean {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return false;
  const blob = new Blob([tripCalendar(trip, link)], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${trip.title.replace(/[^\w -]+/g, '').trim() || 'trip'}.ics`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
  return true;
}

// ---------- packing ----------
export type PackingItem = { id: string; trip_id: string; title: string; category: string; shared: boolean; created_by: string | null; created_at: string; bring_by?: string | null; source?: string | null };
export type PackingCheck = { item_id: string; user_id: string };

export async function packingList(tripId: string) {
  const [items, checks] = await Promise.all([
    supabase.from('packing_items').select('*').eq('trip_id', tripId).order('created_at'),
    supabase.from('packing_checks').select('item_id,user_id').eq('trip_id', tripId),
  ]);
  if (items.error) throw new Error(items.error.message);
  return { items: (items.data ?? []) as PackingItem[], checks: (checks.data ?? []) as PackingCheck[] };
}
export async function addPacking(tripId: string, me: string, rows: { title: string; category?: string; shared?: boolean; source?: string | null; bring_by?: string | null }[]) {
  if (!rows.length) return;
  const { error } = await supabase
    .from('packing_items')
    .insert(rows.map((r) => ({ trip_id: tripId, created_by: me, title: r.title.trim().slice(0, 80), category: r.category ?? 'other', shared: !!r.shared, source: r.source ?? null, bring_by: r.shared ? (r.bring_by ?? null) : null })));
  if (error) throw new Error(error.code === '23505' ? 'Already on the list' : error.message);
}
/** Who brings a group item; null = nobody yet. */
export async function claimPacking(itemId: string, user: string | null) {
  const { error } = await supabase.rpc('claim_packing', { p_item: itemId, p_user: user });
  if (error) throw new Error(error.message);
}
export async function removePacking(id: string) {
  const { error } = await supabase.from('packing_items').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
export async function tickPacking(tripId: string, itemId: string, me: string, on: boolean) {
  const q = on ? supabase.from('packing_checks').insert({ trip_id: tripId, item_id: itemId, user_id: me }) : supabase.from('packing_checks').delete().eq('item_id', itemId).eq('user_id', me);
  const { error } = await q;
  if (error && !/duplicate/i.test(error.message)) throw new Error(error.message);
}
/** AI picks things to pack for this place, season and plan; added to the list. */
export async function suggestPacking(tripId: string) {
  return invoke<{ added: number }>('packing-ai', { trip_id: tripId });
}

// ---------- polls ----------
export type Poll = { question: string; options: string[]; votes: Record<string, number>; closed: boolean };

export async function createPoll(tripId: string, question: string, options: string[]) {
  const { error } = await supabase.rpc('create_poll', { p_trip: tripId, p_question: question, p_options: options });
  if (error) throw new Error(error.message);
}
/** A date poll: everyone ticks every range that works for them. */
export type DatePoll = Omit<Poll, 'votes'> & { type: 'dates'; ranges: { start: string; end: string }[]; votes: Record<string, number[]>; chosen?: number | null };

export async function createDatePoll(tripId: string, ranges: { start: string; end: string; label: string }[]) {
  const { error } = await supabase.rpc('create_date_poll', { p_trip: tripId, p_ranges: ranges });
  if (error) throw new Error(error.message);
}
export async function voteDates(messageId: string, options: number[]) {
  const { error } = await supabase.rpc('vote_dates', { p_message: messageId, p_options: options });
  if (error) throw new Error(error.message);
}
export async function votePoll(messageId: string, option: number | null) {
  const { error } = await supabase.rpc('vote_poll', { p_message: messageId, p_option: option });
  if (error) throw new Error(error.message);
}
export async function closePoll(messageId: string) {
  const { error } = await supabase.rpc('close_poll', { p_message: messageId });
  if (error) throw new Error(error.message);
}
