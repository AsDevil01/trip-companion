import type { IconName } from '@/components/Icon';
import type { StatusKind } from '@/components/ui';

import type { Booking, BookingKind, ItemKind, TravelMode, TravelOption, TripPlan } from './types';
import { plainRide } from './ways';

export const TRAVEL_KINDS: BookingKind[] = ['bus', 'train', 'flight', 'cab', 'drive'];

export const kindIcon: Record<BookingKind | TravelMode, IconName> = {
  bus: 'bus',
  train: 'train',
  flight: 'plane',
  cab: 'car',
  drive: 'car',
  stay: 'home',
  activity: 'compass',
  insurance: 'shield',
  other: 'ticket',
};

export const itemIcon: Record<ItemKind, IconName> = {
  travel: 'route',
  stay: 'home',
  food: 'kitchen',
  sight: 'map-pin',
  activity: 'compass',
  free: 'clock',
};

/**
 * What a booking is called on screen: the hotel that was booked, the operator on the ticket, or the kind of ride
 * ("Getting there · AC sleeper bus") or stay ("Stay · Homestay, Madikeri"). The plan's own name for a bus, a flight or a
 * hotel is a guess, so it is never shown.
 */
export function bookingTitle(b: Booking, plan?: TripPlan | null): string {
  if ((b.status === 'booked' || b.details?.old) && b.details?.hotel?.name) return `Stay · ${b.details.hotel.name}`;
  const cut = b.title.indexOf(' · ');
  const name = b.title.slice(cut + 3);
  if (cut > 0 && b.kind === 'stay' && b.status === 'to_book' && !(b.details?.option && 'id' in b.details.option)) {
    // The plan only knows the kind of stay that fits; the hotel is for the group to choose.
    const s = plan?.stays?.find((x) => x.name === name);
    if (s) return `${b.title.slice(0, cut)} · ${[s.kind.charAt(0).toUpperCase() + s.kind.slice(1), s.area.replace(/^(near|in|at) /i, (w) => w.toLowerCase())].filter(Boolean).join(', ')}`;
  }
  if (cut < 0 || !TRAVEL_KINDS.includes(b.kind)) return b.title;
  const operator = b.status === 'booked' || b.details?.old ? b.details?.ticket?.operator?.trim() : '';
  if (operator) return `${b.title.slice(0, cut)} · ${operator}`;
  const picked = b.details?.option && 'depart' in b.details.option ? (b.details.option as TravelOption) : null;
  const o = picked ?? [...(plan?.getting_there ?? []), ...(plan?.getting_back ?? [])].find((x) => x.title === name);
  // Real trains carry their number.
  return plainRide(b.title, o ?? { mode: b.kind as TravelMode, title: name, depart: '', rail: /\(\d{5}\)/.test(name) || undefined });
}

export function bookingStatus(b: Booking, nameOf: (id?: string | null) => string): { kind: StatusKind; label: string } {
  // Booked for the plan before this one: still a real booking, just not part of the trip now.
  const old = !!b.details?.old;
  if (b.status === 'booked' || old) {
    // Older bookings stored the booker's own point of view ("from your ticket", "added by you"), which reads wrong
    // to everyone else; show those neutrally and name the booker separately.
    let how = b.status_source ?? 'added by hand';
    if (how === 'from your ticket') how = 'from a ticket photo';
    if (/^added by /.test(how)) how = 'added by hand';
    const by = b.details?.booked_by ? nameOf(b.details.booked_by) : '';
    return { kind: old ? 'neutral' : 'booked', label: by ? `Booked by ${by === 'You' ? 'you' : by}, ${how}` : `Booked, ${how}` };
  }
  if (b.status === 'not_needed') return { kind: 'neutral', label: 'Not needed' };
  if (b.details?.requested) return { kind: 'elsewhere', label: `To book, asked ${b.details.requested.to} on WhatsApp` };
  if (b.assignee) return { kind: 'toBook', label: `To book, ${nameOf(b.assignee) === 'You' ? "you're on it" : `${nameOf(b.assignee)} is on it`}` };
  return { kind: 'toBook', label: 'To book, nobody yet' };
}

