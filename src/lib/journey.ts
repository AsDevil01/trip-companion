// The ride there, the ride home, and where the group is between them. An overnight bus leaves the evening before the
// first day and gets home the morning after the last, so "the trip's dates" and "when you leave" are not the same day.
// Times come from the ticket if someone added one, then the option the group chose, then the plan's own pick.
import { TRAVEL_KINDS } from './bookingMeta';
import { addDays, day, isoDay, shortDay } from './format';
import { currentPick } from './picks';
import { clockText, itemMinutes } from './today';
import { departDay } from './travelDates';
import type { Booking, BookingKind, TicketFields, TravelMode, Trip } from './types';
import { kindOfRide } from './ways';

export type Ride = {
  booking: Booking | null;
  kind: BookingKind | TravelMode;
  title: string;
  /** Where you get on, when the ticket or the plan says ("Majestic"). */
  from: string | null;
  /** The day it leaves, YYYY-MM-DD, with the time as people read it ("9:30 PM") and as minutes after midnight. */
  date: string;
  time: string | null;
  at: number | null;
  /** When it gets in. */
  inDate: string;
  inTime: string | null;
  inAt: number | null;
  ticket: TicketFields | null;
  /** The time is from a ticket or a real timetable. Otherwise it's when this kind of ride usually leaves. */
  sure: boolean;
};

export type Phase =
  | { k: 'none' }
  /** Leaves in `days` days (1 = tomorrow). */
  | { k: 'ahead'; days: number; ride: Ride | null }
  /** Leaves later today. */
  | { k: 'leaving'; ride: Ride }
  /** On the way there; the first day hasn't begun. */
  | { k: 'going'; ride: Ride }
  | { k: 'there' }
  /** On the ride home, which can get in the morning after the last day. */
  | { k: 'home'; ride: Ride }
  | { k: 'over' };

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const gap = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** The day and month in "Fri, 11 Dec 2026", "11/12/2026" or "2026-12-11". */
function dayMonth(text?: string): [number, number] | null {
  const s = (text ?? '').toLowerCase();
  let d = 0;
  let m = 0;
  const words = /(\d{1,2})(?:st|nd|rd|th)?[\s,\-/]*([a-z]{3})[a-z]*/.exec(s) ?? null;
  const flipped = /([a-z]{3})[a-z]*[\s,\-/]+(\d{1,2})(?!\d)/.exec(s);
  const digits = /\b(\d{1,2})[/\-.](\d{1,2})[/\-.]\d{2,4}\b/.exec(s);
  const iso = /\b\d{4}-(\d{2})-(\d{2})\b/.exec(s);
  if (iso) [m, d] = [Number(iso[1]), Number(iso[2])];
  else if (words && MONTHS.includes(words[2])) [d, m] = [Number(words[1]), MONTHS.indexOf(words[2]) + 1];
  else if (flipped && MONTHS.includes(flipped[1])) [d, m] = [Number(flipped[2]), MONTHS.indexOf(flipped[1]) + 1];
  else if (digits) [d, m] = [Number(digits[1]), Number(digits[2])];
  return !d || !m || d > 31 || m > 12 ? null : [d, m];
}

/** The date on a ticket as a day, when it falls within a few days of `near`. */
export function ticketDay(text: string | undefined, near: string): string | null {
  const [d, m] = dayMonth(text) ?? [];
  if (!d || !m) return null;
  const y = Number(near.slice(0, 4));
  for (const year of [y, y + 1, y - 1]) {
    const it = `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (Math.abs(gap(near, it)) <= 3) return it;
  }
  return null;
}

/** What to say when a ticket is for another day than the plan; null when it matches, or has no date to read. */
export function ticketCheck(text: string | undefined, planned: string | null, what: 'leave' | 'head home' | 'check in'): string | null {
  if (!planned || !dayMonth(text)) return null;
  const on = ticketDay(text, planned);
  if (on === planned) return null;
  if (!on) return `This one is for ${text!.trim()}. You ${what} on ${day(planned)}. Is it the right ticket?`;
  const n = gap(planned, on);
  return `This one is for ${day(on)}, ${Math.abs(n)} ${Math.abs(n) === 1 ? 'day' : 'days'} ${n > 0 ? 'later' : 'earlier'} than planned.${what === 'check in' ? '' : ' The trip will go by your ticket.'}`;
}

/** "14h", "9h 30m", "1 day 4 hr" → minutes. */
function lasts(t?: string | null): number | null {
  const s = (t ?? '').toLowerCase();
  const days = /(\d+)\s*d/.exec(s);
  const hours = /(\d+(?:\.\d+)?)\s*h/.exec(s);
  const mins = /(\d+)\s*m(?!o)/.exec(s);
  const n = Number(days?.[1] ?? 0) * 1440 + Number(hours?.[1] ?? 0) * 60 + Number(mins?.[1] ?? 0);
  return n > 0 ? Math.round(n) : null;
}

const BACK = /\b(back|return|home)\b/i;

/** The booking for the main journey one way, if the trip has one. */
function legBooking(bookings: Booking[], back: boolean): Booking | null {
  const rides = bookings.filter((b) => TRAVEL_KINDS.includes(b.kind) && b.status !== 'not_needed');
  if (back) return rides.find((b) => /^getting back\b/i.test(b.title)) ?? rides.find((b) => BACK.test(b.title)) ?? null;
  return rides.find((b) => /^getting there\b/i.test(b.title)) ?? rides.find((b) => !BACK.test(b.title) && ['bus', 'train', 'flight'].includes(b.kind)) ?? null;
}

function ride(trip: Trip, bookings: Booking[], back: boolean): Ride | null {
  const base = back ? trip.end_date : trip.start_date;
  if (!base) return null;
  const legs = (back ? trip.plan?.getting_back : trip.plan?.getting_there) ?? [];
  const booking = legBooking(bookings, back);
  const chosen = currentPick(legs, booking);
  const o = chosen && 'depart' in chosen ? chosen : (legs.find((l) => l.best) ?? legs[0]);
  const ticket = booking?.status === 'booked' ? ((booking.details.ticket as TicketFields | undefined) ?? null) : null;
  if (!o && !ticket) return null;
  const at = itemMinutes(ticket?.depart) ?? itemMinutes(o?.depart);
  const planned = departDay(trip.plan, trip.start_date, trip.end_date, back, o) ?? base;
  const date = ticketDay(ticket?.date, planned) ?? planned;
  const inAt = itemMinutes(ticket?.arrive) ?? itemMinutes(o?.arrive);
  // A long train can take more than a night; the length says so when it agrees with the arrival time.
  const len = lasts(o?.duration);
  const end = at != null && len != null ? at + len : null;
  const fits = end != null && inAt != null && Math.min((end - inAt + 14400) % 1440, (inAt - end + 14400) % 1440) <= 90;
  const nights = fits ? Math.round((end! - inAt!) / 1440) : at != null && inAt != null && inAt < at ? 1 : 0;
  // The plan's words ("VRL sleeper from Majestic") say more than the ticket's ("VRL Travels"), unless it's another bus.
  const same = !ticket?.operator || !o?.title || o.title.toLowerCase().includes(ticket.operator.toLowerCase().split(/\s+/)[0]);
  const city = (back ? trip.destination : trip.start_city)?.split(',')[0].trim().toLowerCase();
  const stop = ticket?.from && ticket.from.trim().toLowerCase() !== city ? ticket.from.trim() : (/\bfrom ([^,]+)$/i.exec(same ? (o?.title ?? '') : '')?.[1] ?? null);
  return {
    booking,
    kind: o?.mode ?? booking?.kind ?? 'other',
    // Without a ticket nobody knows which bus it will be, so it goes by its kind.
    title: !same ? ticket!.operator! : !o ? booking!.title : o.rail || ticket?.operator ? o.title : kindOfRide(o),
    from: stop,
    date,
    time: at != null ? clockText(at) : (o?.depart ?? null),
    at,
    inDate: addDays(date, nights),
    inTime: inAt != null ? clockText(inAt) : (o?.arrive ?? null),
    inAt,
    ticket,
    sure: !!ticket?.depart || !!o?.rail,
  };
}

export const rides = (trip: Trip, bookings: Booking[] = []): { there: Ride | null; back: Ride | null } => ({ there: ride(trip, bookings, false), back: ride(trip, bookings, true) });

/** Leaving before the first day or home after the last day, so the trip can say so. Null when it's on the trip's own days. */
export function awayTimes(trip: Trip, bookings: Booking[] = []): { leave: Ride | null; home: Ride | null } {
  const { there, back } = rides(trip, bookings);
  return {
    leave: there && trip.start_date && there.date < trip.start_date ? there : null,
    home: back && trip.end_date && back.inDate > trip.end_date ? back : null,
  };
}

export function phaseOf(trip: Trip, bookings: Booking[] = [], now = new Date()): Phase {
  const start = trip.start_date;
  if (!start) return { k: 'none' };
  const today = isoDay(now);
  const mins = now.getHours() * 60 + now.getMinutes();
  const { there, back } = rides(trip, bookings);
  const out = there && there.date <= start ? there : null;
  const first = out?.date ?? start;
  if (today < first) return { k: 'ahead', days: gap(today, first), ride: out };
  // A late bus gets a quarter of an hour before the app says you're on it.
  if (out && out.date === today && (out.at == null ? today < start : mins < out.at + 15)) return { k: 'leaving', ride: out };
  if (today < start) return { k: 'going', ride: out! };
  const end = trip.end_date ?? start;
  const last = back && back.date > end && gap(end, back.date) <= 2 ? back.date : end;
  if (today < last) return { k: 'there' };
  if (back) {
    const left = back.date < today || (back.date === today && back.at != null && mins >= back.at + 15);
    const inYet = back.inDate < today || (back.inDate === today && back.inAt != null && mins >= back.inAt + 30);
    if (left && !inYet) return { k: 'home', ride: back };
  }
  return today === last ? { k: 'there' } : { k: 'over' };
}

/** "tonight" from five in the evening, otherwise "today". */
export const partOfDay = (at: number | null): string => (at != null && at >= 17 * 60 ? 'tonight' : 'today');

/** When the ride gets in, said from now: "7:00 AM tomorrow". Null without an arrival time. */
export function inBy(r: Ride, now = new Date()): string | null {
  if (!r.inTime) return null;
  const n = gap(isoDay(now), r.inDate);
  return n === 1 ? `${r.inTime} tomorrow` : n > 1 ? `${r.inTime} on ${shortDay(r.inDate)}` : r.inTime;
}

/** "at 9:30 PM" when the time is known, "around 9:30 PM" when it's the usual one. */
export const atTime = (r: Ride): string => (r.time ? `${r.sure ? 'at' : 'around'} ${r.time}` : '');

/** One line about when you go: "You leave tonight at 9:30 PM". */
export function leavingLine(p: Phase, now = new Date()): string | null {
  if (p.k === 'leaving') return `You leave ${partOfDay(p.ride.at)}${p.ride.at != null ? ` ${atTime(p.ride)}` : ''}`;
  if (p.k === 'ahead') return p.days === 1 ? `You leave tomorrow${p.ride?.at != null ? ` ${atTime(p.ride)}` : ''}` : `You leave in ${p.days} days`;
  if (p.k === 'going' || p.k === 'home') {
    const by = inBy(p.ride, now);
    return `You’re on the way${p.k === 'home' ? ' home' : ''}${by ? `, in by ${by}` : ''}`;
  }
  return null;
}

/** What's known about the ticket: "Seats L3, L4, PNR VRL48213", "Booked", "Not booked yet". */
export function ticketLine(r: Ride): string | null {
  if (r.ticket) return [r.ticket.seats && `Seats ${r.ticket.seats}`, r.ticket.pnr && `PNR ${r.ticket.pnr}`].filter(Boolean).join(', ') || 'Ticket saved';
  if (!r.booking) return null;
  return r.booking.status === 'booked' ? 'Booked' : 'Not booked yet';
}
