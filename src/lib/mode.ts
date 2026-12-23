import type { Mode } from './paper/kit';
import type { Trip } from './types';

/** How the trip gets there, for its picture. */
export function tripMode(trip: Trip): Mode | null {
  const legs = trip.plan?.getting_there ?? [];
  const m = (legs.find((l) => l.best) ?? legs[0])?.mode;
  return m === 'bus' || m === 'train' || m === 'flight' ? m : m ? 'car' : null;
}
