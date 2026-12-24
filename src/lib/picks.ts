// What the group is really on: the bus or stay someone picked by hand wins over the plan's own pick, and the cost per
// person follows it. Options are matched by name and time, so a pick keeps its right date after the trip moves.
import { nightsBetween } from './format';
import type { Booking, StayOption, TravelOption, Trip } from './types';

type Option = TravelOption | StayOption;
const nameOf = (o: Option) => ('name' in o ? o.name : o.title);
export const sameOption = (a?: Option | null, b?: Option | null) => !!a && !!b && nameOf(a) === nameOf(b) && ('depart' in a ? a.depart : '') === ('depart' in b ? b.depart : '');

/** The option a booking is on now: picked by hand, else the plan's best, else the first. */
export function currentPick<T extends Option>(list: T[] | undefined, b?: Booking | null): T | undefined {
  const hand = b?.details.option as T | undefined;
  return (hand && (list?.find((o) => sameOption(o, hand)) ?? hand)) || list?.find((o) => o.best) || list?.[0];
}

/** Booked for the place (or from the city) the trip had before; kept only so it can be cancelled. */
export const isOld = (b: { details?: Booking['details'] | null }) => !!b.details?.old;

const legOf = (bookings: Booking[], prefix: string) => bookings.find((b) => !isOld(b) && b.title.startsWith(`${prefix} ·`));

/** The plan's estimate per person, plus or minus what the group's own picks cost. */
export function perPerson(trip: Trip, bookings: Booking[]) {
  const plan = trip.plan;
  const pp = plan?.per_person;
  if (!plan || !pp) return null;
  const own = <T extends Option>(list?: T[]) => list?.find((o) => o.best) ?? list?.[0];
  const nights = Math.max(1, nightsBetween(trip.start_date, trip.end_date));
  const night = (o?: StayOption) => ((o?.price_per_night ?? 0) * (o?.rooms ?? 1) * nights) / Math.max(1, trip.travellers);
  const travel =
    (currentPick(plan.getting_there, legOf(bookings, 'Getting there'))?.price_per_person ?? 0) -
    (own(plan.getting_there)?.price_per_person ?? 0) +
    (currentPick(plan.getting_back, legOf(bookings, 'Getting back'))?.price_per_person ?? 0) -
    (own(plan.getting_back)?.price_per_person ?? 0);
  const stay = Math.round(night(currentPick(plan.stays, legOf(bookings, 'Stay'))) - night(own(plan.stays)));
  const up = (n: number) => Math.max(0, n);
  return { ...pp, travel: up(pp.travel + travel), stay: up(pp.stay + stay), total: up(pp.total + travel + stay) };
}
