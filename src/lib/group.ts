// What friends answer from the invite link and the group sees: who's going, their tastes, and votes tied to a booking.
import { TRAVEL_KINDS } from './bookingMeta';
import { niceError, supabase } from './supabase';
import type { Booking, StayOption, TravelOption } from './types';
import { kindOfRide } from './ways';

export type Food = 'veg' | 'egg' | 'jain' | 'any';
export type Pace = 'relaxed' | 'balanced' | 'packed';
export type Rhythm = 'early' | 'late' | 'either';
/** What the group sees of each other's tastes. Budgets are private (lib/go.ts). */
export type Prefs = { food: Food | null; pace: Pace | null; rhythm: Rhythm | null };
export type MemberPrefs = Prefs & { user_id: string; updated_at: string };

export const FOOD: { value: Food; label: string }[] = [
  { value: 'veg', label: 'Veg' },
  { value: 'egg', label: 'Veg, eggs fine' },
  { value: 'jain', label: 'Jain' },
  { value: 'any', label: 'Anything' },
];
export const PACE: { value: Pace; label: string }[] = [
  { value: 'relaxed', label: 'Relaxed' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'packed', label: 'See it all' },
];
export const RHYTHM: { value: Rhythm; label: string }[] = [
  { value: 'early', label: 'Early riser' },
  { value: 'late', label: 'Late starts' },
  { value: 'either', label: 'Either' },
];

const label = <V extends string>(list: { value: V; label: string }[], v: V | null) => list.find((x) => x.value === v)?.label ?? null;
export const prefLabels = (p: Prefs) => [label(FOOD, p.food), label(PACE, p.pace), p.rhythm === 'either' ? null : label(RHYTHM, p.rhythm)].filter(Boolean) as string[];

export async function previewPeople(token: string): Promise<{ names: string[]; waiting: number }> {
  const { data } = await supabase.rpc('trip_preview_people', { p_token: token });
  const row = (Array.isArray(data) ? data[0] : null) as { names: string[] | null; waiting: number } | null;
  return { names: row?.names ?? [], waiting: row?.waiting ?? 0 };
}

export async function declineInvite(token: string, name?: string) {
  const { error } = await supabase.rpc('decline_invite', { p_token: token, p_name: name ?? null });
  if (error) throw new Error(niceError(error));
}

export async function savePrefs(tripId: string, p: Prefs) {
  const { error } = await supabase.rpc('set_trip_prefs', { p_trip: tripId, p_food: p.food, p_pace: p.pace, p_budget: null, p_rhythm: p.rhythm });
  if (error) throw new Error(niceError(error));
}

export async function loadPrefs(tripId: string): Promise<MemberPrefs[]> {
  const { data } = await supabase.from('trip_prefs').select('user_id,food,pace,rhythm,updated_at').eq('trip_id', tripId);
  return (data ?? []) as MemberPrefs[];
}

const WANTS: Record<Pace, string> = { relaxed: 'relaxed days', balanced: 'a balanced pace', packed: 'to see it all' };

/** What most of the group wants, in a few words, plus what the plan should keep in mind. */
export function groupSummary(all: MemberPrefs[]) {
  const n = all.length;
  const count = <K extends keyof Prefs>(k: K, v: Prefs[K]) => all.filter((p) => p[k] === v).length;
  const vegish = all.filter((p) => p.food === 'veg' || p.food === 'egg' || p.food === 'jain').length;
  const jain = count('food', 'jain');
  const lines: string[] = [];
  if (vegish) lines.push(n === 1 ? (jain ? 'Jain' : 'Veg') : vegish === n ? (jain ? `All veg, ${jain} Jain` : 'All veg') : `${vegish} of ${n} veg`);
  const paces = PACE.map((x) => [x, count('pace', x.value)] as const).sort((a, b) => b[1] - a[1]);
  const [first, second] = paces;
  if (first[1]) {
    if (n === 1) lines.push(`${first[0].label} pace`);
    else if (first[1] === n) lines.push(`Everyone wants ${WANTS[first[0].value]}`);
    else if (first[1] === second[1]) lines.push('Mixed on pace');
    else lines.push(`${first[1]} of ${n} want ${WANTS[first[0].value]}`);
  }
  return { lines, vegMajority: vegish * 2 > n, vegCount: vegish };
}

export type BookingPoll = {
  type: 'booking';
  booking_id: string;
  kind: string;
  question: string;
  options: string[];
  picks: unknown[];
  votes: Record<string, number>;
  closed: boolean;
  decided?: number;
};

export async function createBookingPoll(bookingId: string, question: string, options: string[], picks: unknown[]): Promise<string> {
  const { data, error } = await supabase.rpc('create_booking_poll', { p_booking: bookingId, p_question: question, p_options: options, p_picks: picks });
  if (error) throw new Error(niceError(error));
  return data as string;
}

export async function decideBookingPoll(messageId: string, option: number) {
  const { error } = await supabase.rpc('decide_booking_poll', { p_message: messageId, p_option: option });
  if (error) throw new Error(niceError(error));
}

/** The change to a booking when an option is picked (a train picked for "Getting there · <bus>" makes it a train booking). */
export function pickPatch(b: Booking, o: TravelOption | StayOption): Partial<Booking> {
  const back = /\b(back|return|home)\b/i.test(b.title);
  const mainLeg = TRAVEL_KINDS.includes(b.kind) && /^getting (there|back)\b/i.test(b.title);
  const t = 'mode' in o ? (o as TravelOption) : null;
  const switchMode = mainLeg && t && t.mode !== b.kind && TRAVEL_KINDS.includes(t.mode as never);
  // The title names the bus or the place to stay, so it follows the pick.
  const stay = b.kind === 'stay' && 'name' in o && /^stay\b/i.test(b.title) ? { title: `Stay · ${(o as StayOption).name}`.slice(0, 160) } : {};
  return {
    details: { ...b.details, option: o },
    ...stay,
    ...(mainLeg && t ? { title: `${back ? 'Getting back' : 'Getting there'} · ${t.rail ? t.title : kindOfRide(t)}`.slice(0, 160) } : {}),
    ...(switchMode ? { kind: t!.mode as Booking['kind'] } : {}),
  };
}
