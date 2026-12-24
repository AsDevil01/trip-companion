import type { IconName } from '@/components/Icon';
import type { StatusKind } from '@/components/ui';

import type { Booking, BookingKind, ItemKind, TravelMode } from './types';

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

/** "Stay · Zostel Gokarna", or the hotel that was really booked for it. */
export const bookingTitle = (b: Booking): string => ((b.status === 'booked' || b.details?.old) && b.details?.hotel?.name ? `Stay · ${b.details.hotel.name}` : b.title);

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

export const TRAVEL_KINDS: BookingKind[] = ['bus', 'train', 'flight', 'cab', 'drive'];
