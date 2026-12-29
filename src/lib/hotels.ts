import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { hotelsAvailable } from './api';

import type { Booking, StayOption, Trip } from './types';

/** true when live hotel search works, false when it doesn't, null while checking. */
export function useHotelsAvailable() {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    hotelsAvailable().then((v) => live && setOn(v));
    return () => {
      live = false;
    };
  }, []);
  return on;
}

/** "8.6 Excellent" for a 10-point score, "4.3 of 5" for a 5-point one. */
export function ratingText(r: number | null | undefined, reviews?: number | null) {
  if (!r) return '';
  const ten = r > 5;
  const score = ten ? r : r * 2;
  const word = score >= 9 ? 'Superb' : score >= 8.5 ? 'Excellent' : score >= 8 ? 'Very good' : score >= 7 ? 'Good' : 'Okay';
  const rev = reviews ? `, ${reviews.toLocaleString('en-IN')} reviews` : '';
  return `${ten ? r.toFixed(1) : `${r.toFixed(1)}/5`} ${word}${rev}`;
}

/** Rooms for the group: the plan's pick if it has one, otherwise two to a room. */
export function roomsFor(trip: Trip) {
  const best = (trip.plan?.stays ?? []).find((s: StayOption) => s.best) ?? trip.plan?.stays?.[0];
  const people = Math.max(1, trip.travellers ?? 2);
  const r = best?.rooms ? Math.round(best.rooms) : Math.max(1, Math.floor(people / 2));
  return Math.max(1, Math.min(people, r));
}

/** A hotel from the search as something the group can choose. Its guide price is kept per room, with the day it was looked up. */
export function asStay(h: { id: string; name: string; area?: string | null; perNight: number; photo?: string | null; rating?: number | null }, rooms: number): StayOption {
  return { id: h.id, name: h.name, kind: 'Hotel', area: h.area ?? '', price_per_night: Math.round(h.perNight / Math.max(1, rooms)), rooms: Math.max(1, rooms), photo: h.photo ?? null, rating: h.rating ?? null, seen_at: new Date().toISOString() };
}

/** The stay this trip still has to book, where hotels are put aside for the group. */
export const stayToBook = (bookings: Booking[], id?: string | null) => bookings.find((b) => b.id === id && b.kind === 'stay') ?? bookings.find((b) => b.kind === 'stay' && b.status === 'to_book') ?? null;

/** Puts a hotel aside for the group, or takes it off again. Keeps the last six. */
export function toggleStay(b: Booking, s: StayOption): Partial<Booking> {
  const list = b.details.shortlist ?? [];
  const had = list.some((x) => x.id === s.id);
  return { details: { ...b.details, shortlist: had ? list.filter((x) => x.id !== s.id) : [...list, s].slice(-6) } };
}

export function cleanBoard(b?: string | null) {
  if (!b) return '';
  const t = b.toLowerCase();
  if (/room only|ro\b/.test(t)) return 'Room only';
  if (/breakfast|bb\b/.test(t)) return 'Breakfast included';
  if (/half board|hb\b/.test(t)) return 'Breakfast and dinner';
  if (/full board|fb\b/.test(t)) return 'All meals';
  if (/all inclusive|ai\b/.test(t)) return 'All inclusive';
  return b;
}

// ---------- the booking in progress, kept across the payment page's redirect ----------
export type Checkout = {
  tripId: string;
  bookingId?: string;
  hotelId: string;
  hotelName: string;
  photo?: string | null;
  room: string;
  board?: string;
  total: number;
  currency: string;
  checkin: string;
  checkout: string;
  guests: number;
  rooms: number;
  refundable: boolean;
  holder: { firstName: string; lastName: string; email: string; phone: string };
  prebookId: string;
  transactionId: string;
  mode: 'sandbox' | 'live';
};

const key = (prebookId: string) => `tc.checkout.${prebookId}`;

export function saveCheckout(c: Checkout) {
  if (Platform.OS !== 'web' || typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(key(c.prebookId), JSON.stringify(c));
    localStorage.setItem(key(c.prebookId), JSON.stringify(c));
  } catch {
    // private mode: the done page will say it can't find the details
  }
}

export function loadCheckout(prebookId: string): Checkout | null {
  if (Platform.OS !== 'web') return null;
  try {
    const raw = sessionStorage.getItem(key(prebookId)) ?? localStorage.getItem(key(prebookId));
    return raw ? (JSON.parse(raw) as Checkout) : null;
  } catch {
    return null;
  }
}

/** Remembers that a booking was finished, so a reload doesn't book twice. */
export function markBooked(prebookId: string, result: unknown) {
  if (Platform.OS !== 'web') return;
  try {
    localStorage.setItem(`${key(prebookId)}.done`, JSON.stringify(result));
  } catch {
    // ignore
  }
}

export function bookedResult<T>(prebookId: string): T | null {
  if (Platform.OS !== 'web') return null;
  try {
    const raw = localStorage.getItem(`${key(prebookId)}.done`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
