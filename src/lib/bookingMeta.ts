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

export function bookingStatus(b: Booking, nameOf: (id?: string | null) => string): { kind: StatusKind; label: string } {
  if (b.status === 'booked') return { kind: 'booked', label: `Booked · ${b.status_source ?? 'added by hand'}` };
  if (b.status === 'not_needed') return { kind: 'neutral', label: 'Not needed' };
  if (b.details?.requested) return { kind: 'elsewhere', label: `To book · asked ${b.details.requested.to} on WhatsApp` };
  if (b.assignee) return { kind: 'toBook', label: `To book · ${nameOf(b.assignee) === 'You' ? "you're on it" : `${nameOf(b.assignee)} is on it`}` };
  return { kind: 'toBook', label: 'To book · nobody yet' };
}

export const TRAVEL_KINDS: BookingKind[] = ['bus', 'train', 'flight', 'cab', 'drive'];
