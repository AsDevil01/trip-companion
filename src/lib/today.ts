// The trip day at a glance: which day it is, what's next, when to leave, and moving the rest of the day when late.
import type { PlanItem, TripPlan } from './types';

/** "9:30 AM", "21:45" → minutes since midnight; null for "Morning" and other words. */
export function itemMinutes(t?: string | null): number | null {
  const m = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(t ?? '');
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  const ap = m[3]?.toLowerCase();
  if (h > 23 || min > 59) return null;
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  return h * 60 + min;
}

/** 645 → "10:45 AM" */
export function clockText(mins: number): string {
  const m = ((Math.round(mins) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "in 40 min", "in 1h 10 min" */
export function inText(mins: number): string {
  if (mins < 60) return `in ${Math.max(1, Math.round(mins))} min`;
  // Past an hour, five minutes either way doesn't matter.
  const m5 = Math.round(mins / 5) * 5;
  const h = Math.floor(m5 / 60);
  const r = m5 % 60;
  return `in ${h}h${r ? ` ${r} min` : ''}`;
}

export function greeting(now = new Date()): string {
  const h = now.getHours();
  return h < 12 ? 'Good morning.' : h < 17 ? 'Good afternoon.' : 'Good evening.';
}

/**
 * Which item is next today: the first one that hasn't started more than 15 minutes ago.
 * Items without a clock time ("Evening") stay in order after the last timed item before them.
 */
export function nextIndex(items: PlanItem[], nowMins: number): number {
  let lastTimed = -1;
  for (let i = 0; i < items.length; i++) {
    const t = itemMinutes(items[i].time);
    if (t != null) lastTimed = t;
    if ((t ?? lastTimed) >= nowMins - 15) return i;
  }
  return -1;
}

/**
 * The plan with today's remaining items moved later. Travel items keep their time, because buses and trains
 * don't wait; booked tickets are never touched.
 */
export function shiftRest(plan: TripPlan, dayIdx: number, fromItem: number, mins: number): { plan: TripPlan; moved: number } {
  let moved = 0;
  const days = plan.days.map((d, di) => {
    if (di !== dayIdx) return d;
    return {
      ...d,
      items: d.items.map((it, ii) => {
        if (ii < fromItem || it.kind === 'travel') return it;
        const t = itemMinutes(it.time);
        if (t == null || t + mins >= 24 * 60) return it;
        moved++;
        return { ...it, time: clockText(t + mins) };
      }),
    };
  });
  return { plan: { ...plan, days }, moved };
}
