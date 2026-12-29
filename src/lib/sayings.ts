// Things worth saying to Trip AI about this very plan, so the first change is one tap away.
import { itemMinutes } from './today';
import type { Booking, Trip } from './types';

const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MODE: Record<string, string> = { train: 'Go by train instead', bus: 'Go by bus instead', flight: 'Fly there instead' };

/** Three or four short ones, the most useful first. `q` is what gets sent when it says more than the button does. */
export function sayings(trip: Trip, bookings: Booking[]): { say: string; q: string }[] {
  const plan = trip.plan;
  if (!plan) return [];
  const out: { say: string; q: string }[] = [];
  const days = plan.days ?? [];
  const dayName = (i: number) => {
    const d = new Date(`${days[i]?.date}T12:00:00`);
    return Number.isNaN(d.getTime()) || days.length > 7 ? `Day ${i + 1}` : WD[d.getDay()];
  };
  // A morning that starts early.
  const starts = days.map((d) => Math.min(...(d.items ?? []).filter((x) => x.kind !== 'travel' && x.kind !== 'stay').map((x) => itemMinutes(x.time) ?? 24 * 60), 24 * 60));
  const early = starts.findIndex((m) => m <= 8 * 60 + 45);
  if (early >= 0) out.push({ say: `Start ${dayName(early)} later`, q: `Start day ${early + 1} later, around 10 AM` });
  // The day with the most in it.
  const full = days.map((d) => (d.items ?? []).filter((x) => x.kind === 'sight' || x.kind === 'activity').length);
  const most = full.indexOf(Math.max(...full, 0));
  if (full[most] >= 3) out.push({ say: `Fewer stops on ${dayName(most)}`, q: `Make day ${most + 1} more relaxed, with fewer stops` });
  // Another way there, when nothing is booked yet.
  const rideOpen = !bookings.some((b) => ['bus', 'train', 'flight', 'cab', 'drive'].includes(b.kind) && b.status === 'booked');
  const now = (plan.getting_there ?? []).find((o) => o.best)?.mode ?? plan.getting_there?.[0]?.mode;
  const other = ['train', 'bus', 'flight'].find((m) => m !== now && (plan.getting_there ?? []).some((o) => o.mode === m));
  if (rideOpen && other) out.push({ say: MODE[other], q: `Go ${other === 'flight' ? 'by flight' : `by ${other}`} both ways` });
  if ((plan.stays ?? []).length > 1 && !bookings.some((b) => b.kind === 'stay' && b.status === 'booked')) out.push({ say: 'Find a cheaper stay', q: 'Pick a cheaper stay' });
  out.push({ say: 'Add a sunset spot', q: 'Add a good place to watch the sunset' });
  return out.slice(0, 4);
}
