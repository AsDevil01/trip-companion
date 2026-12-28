import type { Trip } from './types';

/** How the group gets there. */
export type Mode = 'car' | 'bus' | 'train' | 'flight';

/** What a way to travel looks like in a picture. */
export const vehicle = (m?: string | null): Mode | null => (m === 'bus' || m === 'train' || m === 'flight' ? m : m ? 'car' : null);

/** How the trip gets there, for its picture. */
export function tripMode(trip: Trip): Mode | null {
  const legs = trip.plan?.getting_there ?? [];
  return vehicle((legs.find((l) => l.best) ?? legs[0])?.mode);
}
