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

/**
 * What the trip costs each. It starts as the plan's estimate and gets exact as people pick and book: a ride they chose
 * replaces the plan's own, a hotel they chose counts at its price, and once something is booked what was paid counts.
 */
export function perPerson(trip: Trip, bookings: Booking[]) {
  const plan = trip.plan;
  const pp = plan?.per_person;
  if (!plan || !pp) return null;
  const people = Math.max(1, trip.travellers);
  const own = <T extends Option>(list?: T[]) => list?.find((o) => o.best) ?? list?.[0];
  const nights = Math.max(1, nightsBetween(trip.start_date, trip.end_date));
  const night = (o?: StayOption) => ((o?.price_per_night ?? 0) * (o?.rooms ?? 1) * nights) / people;
  const paid = (b?: Booking) => (b?.status === 'booked' && Number(b.amount) > 0 ? Number(b.amount) / people : null);
  const leg = (list: TravelOption[] | undefined, name: string) => {
    const b = legOf(bookings, name);
    return (paid(b) ?? currentPick(list, b)?.price_per_person ?? 0) - (own(list)?.price_per_person ?? 0);
  };
  const up = (n: number) => Math.max(0, Math.round(n));
  const travel = up(pp.travel + leg(plan.getting_there, 'Getting there') + leg(plan.getting_back, 'Getting back'));
  const bed = legOf(bookings, 'Stay');
  const pick = currentPick(plan.stays, bed);
  const stay = up(paid(bed) ?? (pick && pick !== own(plan.stays) ? night(pick) : pp.stay));
  return { ...pp, travel, stay, total: up(pp.total - pp.travel - pp.stay + travel + stay) };
}
