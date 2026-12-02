import type { PlanItem, TravelOption, TripPlan } from './types';

/** "11:00 PM" -> minutes after midnight. */
function clock(t?: string): number | null {
  const m = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i.exec(t ?? '');
  if (!m) return null;
  let h = Number(m[1]) % 12;
  if (m[3].toLowerCase() === 'pm') h += 12;
  return h * 60 + Number(m[2] ?? 0);
}

function shift(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const isTravel = (i: PlanItem) => i.kind === 'travel' || /arriv|reach|land|depart|leave|board/i.test(i.title);

function hasNear(items: PlanItem[], t: number, within: number, morningOnly: boolean) {
  return items.some((i) => {
    const x = clock(i.time);
    return x != null && isTravel(i) && Math.abs(x - t) <= within && (!morningOnly || x < 12 * 60);
  });
}

/**
 * The day a way there (or back) actually leaves. An overnight bus that arrives on the first morning of the
 * trip leaves the evening before, so its date is the day before the trip starts.
 */
export function departDay(plan: TripPlan | null | undefined, start: string | null, end: string | null, back: boolean, o?: Partial<TravelOption> | null): string | null {
  const base = back ? end : start;
  if (!base || !o) return base;
  if (o.depart_date && /^\d{4}-\d{2}-\d{2}$/.test(o.depart_date)) return o.depart_date;
  const dep = clock(o.depart);
  const arr = clock(o.arrive);
  if (dep == null || arr == null || arr >= dep) return base; // arrives the same day it leaves
  const days = plan?.days ?? [];
  const d = days.find((x) => x.date === base) ?? (back ? days[days.length - 1] : days[0]);
  const items = d?.items ?? [];
  if (hasNear(items, dep, 60, false)) return base; // that day ends with the evening departure
  if (hasNear(items, arr, 90, true)) return shift(base, -1); // that day starts with the morning arrival
  return base;
}
