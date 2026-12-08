// Trip AI's edits: the operations it may ask for, checked and applied to a working copy of the trip, with a
// plain-English line per change. Pure functions (no database), so they are easy to test.

export const ITEM_KINDS = ['travel', 'stay', 'food', 'sight', 'activity', 'free'] as const;
export const OPS = [
  'add_item',
  'update_item',
  'move_item',
  'remove_item',
  'replace_day',
  'set_trip',
  'choose_option',
  'set_booking',
  'add_expense',
  'remove_expense',
] as const;
export type OpName = (typeof OPS)[number];

/** One edit as the model writes it. Refs come from the snapshot: D2 (day 2), D2.3 (its 3rd item), T1/B1 (ways there/back), S1, K1, E1, M1. */
export type Op = {
  op: OpName;
  day?: number;
  item?: string;
  to_day?: number;
  time?: string;
  title?: string;
  kind?: string;
  place?: string;
  duration?: string;
  cost_per_person?: number;
  note?: string;
  items?: Item[];
  label?: string;
  start_date?: string;
  end_date?: string;
  travellers?: number;
  budget_per_person?: number;
  trip_title?: string;
  option?: string;
  booking?: string;
  status?: string;
  expense?: string;
  amount?: number;
  paid_by?: string;
  split_with?: string[];
  category?: string;
};

export type Item = { time: string; title: string; kind: string; place?: string; duration?: string; cost_per_person?: number; note?: string };
type Day = { date: string; label: string; items: Item[] };
type Option = { mode?: string; title: string; depart?: string; arrive?: string; duration?: string; price_per_person: number; best?: boolean; depart_date?: string; name?: string; kind?: string; area?: string; price_per_night?: number; rooms?: number };
// deno-lint-ignore no-explicit-any
export type Plan = Record<string, any> & { days: Day[]; getting_there: Option[]; getting_back: Option[]; stays: Option[]; per_person: Record<string, number> };
export type TripRow = { title: string; start_date: string | null; end_date: string | null; travellers: number; budget_per_person: number | null; plan: Plan };
export type BookingRow = { id: string; kind: string; title: string; status: string; status_source: string | null; details: Record<string, unknown>; amount: number | null; paid_by: string | null };
export type ExpenseRow = { id: string; title: string; category: string; amount: number; paid_by: string; split: { user_id: string; share: number }[]; created_by?: string };
export type Member = { user_id: string; role: string; name: string };

export type State = {
  trip: TripRow;
  bookings: BookingRow[];
  expenses: ExpenseRow[];
  addExpenses: Omit<ExpenseRow, 'id'>[];
  removeExpenses: ExpenseRow[];
};

export type Outcome = {
  state: State;
  /** One plain line per change, e.g. "Day 2: Lunch moved to 2:00 PM". */
  changes: string[];
  /** Changes that need a confirm tap even for planners: dates, people, deleting expenses, undoing bookings. */
  big: boolean;
  /** Only expense adds by the person themself: fine for any member to apply. */
  memberSafe: boolean;
  problems: string[];
};

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/** Minutes after midnight for "9:30 AM", "21:15" or "9 pm"; null if not a time. */
export function minutes(t?: string): number | null {
  if (!t) return null;
  const m = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(t);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (m[3]) h = (h % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}
/** "14:00" or "2 pm" → "2:00 PM". Text that isn't a time ("Evening") is kept. */
export function niceTime(t?: string): string {
  const m = minutes(t);
  if (m == null) return String(t ?? '').slice(0, 20);
  const h = Math.floor(m / 60);
  return `${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
const sortDay = (d: Day) => d.items.sort((a, b) => (minutes(a.time) ?? 9999) - (minutes(b.time) ?? 9999));
const str = (v: unknown, n = 120) => String(v ?? '').trim().slice(0, n);

function cleanItem(x: Partial<Item>): Item {
  const out: Item = { time: niceTime(x.time) || '', title: str(x.title, 120), kind: (ITEM_KINDS as readonly string[]).includes(String(x.kind)) ? String(x.kind) : 'sight' };
  if (x.place) out.place = str(x.place, 120);
  if (x.duration) out.duration = str(x.duration, 30);
  if (x.cost_per_person && Number(x.cost_per_person) > 0) out.cost_per_person = Math.round(Number(x.cost_per_person));
  if (x.note) out.note = str(x.note, 240);
  return out;
}

const iso = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);
const shift = (d: string, n: number) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
const dayName = (d?: string) => {
  if (!d) return '';
  const x = new Date(`${d}T00:00:00Z`);
  return Number.isNaN(x.getTime()) ? d : x.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
};

/** The text snapshot the model sees, with the refs it uses for edits. */
export function snapshot(s: { trip: TripRow; bookings: BookingRow[]; expenses: ExpenseRow[]; members: Member[]; me: string; destination?: string | null; startCity?: string | null }) {
  const p = s.trip.plan;
  const who = (id: string) => {
    const i = s.members.findIndex((m) => m.user_id === id);
    return i >= 0 ? `M${i + 1} ${s.members[i].name}` : 'someone who left';
  };
  const lines: string[] = [];
  lines.push(`Trip "${s.trip.title}" to ${s.destination ?? p.destination ?? '?'} from ${s.startCity ?? '?'}, ${s.trip.start_date} to ${s.trip.end_date}, ${s.trip.travellers} people${s.trip.budget_per_person ? `, budget ${inr(s.trip.budget_per_person)} per person` : ''}.`);
  if (p.per_person) lines.push(`Cost per person: ${inr(p.per_person.total ?? 0)} (travel ${inr(p.per_person.travel ?? 0)}, stay ${inr(p.per_person.stay ?? 0)}, food ${inr(p.per_person.food ?? 0)}, local ${inr(p.per_person.local ?? 0)}).`);
  lines.push('People:');
  s.members.forEach((m, i) => lines.push(`  M${i + 1} ${m.name} (${m.role})${m.user_id === s.me ? ' ← the person asking' : ''}`));
  lines.push('Days:');
  (p.days ?? []).forEach((d, i) => {
    lines.push(`  D${i + 1} ${dayName(d.date)} (${d.date}) "${d.label}"`);
    d.items.forEach((it, j) => lines.push(`    D${i + 1}.${j + 1} ${it.time} ${it.title} [${it.kind}]${it.place ? ` at ${it.place}` : ''}${it.duration ? `, ${it.duration}` : ''}${it.cost_per_person ? `, ${inr(it.cost_per_person)}/person` : ''}`));
  });
  const opt = (o: Option) => `${o.mode ?? ''} ${o.title}, ${o.depart ?? ''}→${o.arrive ?? ''}${o.depart_date ? ` leaves ${o.depart_date}` : ''}, ${inr(o.price_per_person)}/person${o.best ? ' (chosen)' : ''}`;
  lines.push('Ways there:');
  (p.getting_there ?? []).forEach((o, i) => lines.push(`  T${i + 1} ${opt(o)}`));
  lines.push('Ways back:');
  (p.getting_back ?? []).forEach((o, i) => lines.push(`  B${i + 1} ${opt(o)}`));
  lines.push('Stays:');
  (p.stays ?? []).forEach((o, i) => lines.push(`  S${i + 1} ${o.name} (${o.kind}, ${o.area}), ${inr(o.price_per_night ?? 0)}/room/night × ${o.rooms} rooms${o.best ? ' (chosen)' : ''}`));
  lines.push('Bookings:');
  s.bookings.forEach((b, i) => lines.push(`  K${i + 1} ${b.title}: ${b.status === 'booked' ? 'booked' : b.status === 'not_needed' ? 'not needed' : 'to book'}`));
  lines.push('Expenses:');
  if (!s.expenses.length) lines.push('  none yet');
  s.expenses.forEach((e, i) => lines.push(`  E${i + 1} ${e.title} ${inr(e.amount)} paid by ${who(e.paid_by)}, split between ${e.split.map((x) => who(x.user_id).replace(/^M\d+ /, '')).join(', ')}`));
  return lines.join('\n');
}

/** Equal split in paise, extra paise going to the payer first. */
export function equalSplit(amount: number, people: string[], payer?: string) {
  if (!people.length) return [];
  const paise = Math.round(amount * 100);
  const base = Math.floor(paise / people.length);
  let left = paise - base * people.length;
  const order = payer && people.includes(payer) ? [payer, ...people.filter((p) => p !== payer)] : people;
  const extra = new Map<string, number>();
  for (const p of order) {
    if (left <= 0) break;
    extra.set(p, 1);
    left -= 1;
  }
  return people.map((p) => ({ user_id: p, share: (base + (extra.get(p) ?? 0)) / 100 }));
}

/** Applies the model's edits to a copy of the trip. Edits it can't use are skipped and listed in `problems`. */
export function applyOps(start: Omit<State, 'addExpenses' | 'removeExpenses'>, ops: Op[], members: Member[], me: string): Outcome {
  const state: State = { trip: clone(start.trip), bookings: clone(start.bookings), expenses: clone(start.expenses), addExpenses: [], removeExpenses: [] };
  const plan = state.trip.plan;
  plan.days ??= [];
  const changes: string[] = [];
  const problems: string[] = [];
  let big = false;
  let memberSafe = true;
  const dayAt = (n?: number) => (n && n >= 1 && n <= plan.days.length ? plan.days[n - 1] : null);
  const label = (n: number) => `Day ${n}`;
  // Items are found by their ref in the snapshot the model saw, even after earlier edits move things around.
  const original = plan.days.map((d) => [...d.items]);
  const itemRef = (ref?: string): { day: Day; item: Item; n: number } | null => {
    const m = /^D(\d+)\.(\d+)$/i.exec(String(ref ?? '').trim());
    if (!m) return null;
    const item = original[Number(m[1]) - 1]?.[Number(m[2]) - 1];
    if (!item) return null;
    for (let i = 0; i < plan.days.length; i++) if (plan.days[i].items.includes(item)) return { day: plan.days[i], item, n: i + 1 };
    return null;
  };
  const memberRef = (ref?: string) => {
    const m = /^M(\d+)/i.exec(String(ref ?? '').trim());
    return m ? members[Number(m[1]) - 1]?.user_id ?? null : null;
  };
  const refIndex = (prefix: string, ref?: string) => {
    const m = new RegExp(`^${prefix}(\\d+)$`, 'i').exec(String(ref ?? '').trim());
    return m ? Number(m[1]) - 1 : -1;
  };

  for (const op of ops.slice(0, 12)) {
    if (op.op !== 'add_expense') memberSafe = false;
    switch (op.op) {
      case 'add_item': {
        const d = dayAt(op.day);
        if (!d || !op.title) {
          problems.push(`couldn't add "${op.title ?? ''}": no such day`);
          break;
        }
        const it = cleanItem(op);
        d.items.push(it);
        sortDay(d);
        changes.push(`${label(op.day!)}: added ${it.time ? `${it.time} ` : ''}${it.title}`);
        break;
      }
      case 'update_item': {
        const r = itemRef(op.item);
        if (!r) {
          problems.push(`couldn't find ${op.item}`);
          break;
        }
        const before = `${r.item.time} ${r.item.title}`;
        const next = cleanItem({ ...r.item, ...Object.fromEntries(Object.entries({ time: op.time, title: op.title, kind: op.kind, place: op.place, duration: op.duration, cost_per_person: op.cost_per_person, note: op.note }).filter(([, v]) => v !== undefined && v !== '')) });
        Object.keys(r.item).forEach((k) => delete (r.item as Record<string, unknown>)[k]);
        Object.assign(r.item, next);
        sortDay(r.day);
        const sameTitle = before.endsWith(` ${r.item.title}`);
        changes.push(sameTitle && !before.startsWith(`${r.item.time} `) ? `${label(r.n)}: ${r.item.title} moved to ${r.item.time}` : `${label(r.n)}: ${before} → ${r.item.time} ${r.item.title}`);
        break;
      }
      case 'move_item': {
        const r = itemRef(op.item);
        const to = dayAt(op.to_day ?? r?.n);
        if (!r || !to) {
          problems.push(`couldn't move ${op.item}`);
          break;
        }
        r.day.items.splice(r.day.items.indexOf(r.item), 1);
        if (op.time) r.item.time = niceTime(op.time);
        to.items.push(r.item);
        sortDay(to);
        const toN = plan.days.indexOf(to) + 1;
        changes.push(toN === r.n ? `${label(r.n)}: ${r.item.title} moved to ${r.item.time}` : `${r.item.title} moved from ${label(r.n)} to ${label(toN)}${op.time ? ` at ${r.item.time}` : ''}`);
        break;
      }
      case 'remove_item': {
        const r = itemRef(op.item);
        if (!r) {
          problems.push(`couldn't find ${op.item}`);
          break;
        }
        r.day.items.splice(r.day.items.indexOf(r.item), 1);
        changes.push(`${label(r.n)}: removed ${r.item.title}`);
        break;
      }
      case 'replace_day': {
        const d = dayAt(op.day);
        const items = (op.items ?? []).filter((x) => x && x.title).slice(0, 12).map(cleanItem);
        if (!d || !items.length) {
          problems.push(`couldn't rebuild day ${op.day}`);
          break;
        }
        d.items = items;
        sortDay(d);
        if (op.label) d.label = str(op.label, 80);
        changes.push(`${label(op.day!)} rebuilt: ${items.map((x) => x.title).slice(0, 4).join(', ')}${items.length > 4 ? '…' : ''}`);
        break;
      }
      case 'set_trip': {
        if (op.trip_title) {
          state.trip.title = str(op.trip_title, 80);
          plan.title = state.trip.title;
          changes.push(`Trip renamed to "${state.trip.title}"`);
        }
        const start = iso(op.start_date) ?? state.trip.start_date;
        const end = iso(op.end_date) ?? (iso(op.start_date) && state.trip.start_date && state.trip.end_date ? shift(iso(op.start_date)!, daysBetween(state.trip.start_date, state.trip.end_date)) : state.trip.end_date);
        if ((iso(op.start_date) || iso(op.end_date)) && start && end && (start !== state.trip.start_date || end !== state.trip.end_date)) {
          if (daysBetween(start, end) < 0 || daysBetween(start, end) > 20) {
            problems.push('those dates don’t work');
          } else {
            big = true;
            const offset = state.trip.start_date ? daysBetween(state.trip.start_date, start) : 0;
            const want = daysBetween(start, end) + 1;
            for (const d of plan.days) if (iso(d.date)) d.date = shift(d.date, offset);
            for (const o of [...(plan.getting_there ?? []), ...(plan.getting_back ?? [])]) if (iso(o.depart_date)) o.depart_date = shift(o.depart_date!, offset);
            // A longer trip gets free days at the end; a shorter one loses its last days.
            while (plan.days.length < want) plan.days.push({ date: shift(start, plan.days.length), label: 'Free day', items: [] });
            if (plan.days.length > want) {
              const dropped = plan.days.splice(want);
              changes.push(`Removed ${dropped.length === 1 ? 'the last day' : `the last ${dropped.length} days`} from the plan`);
            }
            const back = (plan.getting_back ?? []).filter((o) => iso(o.depart_date));
            for (const o of back) if (o.depart_date! > end) o.depart_date = end;
            state.trip.start_date = start;
            state.trip.end_date = end;
            plan.start_date = start;
            plan.end_date = end;
            plan.nights = want - 1;
            changes.push(`Dates: ${dayName(start)} → ${dayName(end)}`);
          }
        }
        if (op.travellers && op.travellers !== state.trip.travellers) {
          if (op.travellers < 1 || op.travellers > 30) problems.push('number of people must be 1–30');
          else {
            big = true;
            changes.push(`People: ${state.trip.travellers} → ${op.travellers}`);
            state.trip.travellers = Math.round(op.travellers);
          }
        }
        if (op.budget_per_person && op.budget_per_person !== state.trip.budget_per_person) {
          state.trip.budget_per_person = Math.max(500, Math.round(op.budget_per_person));
          changes.push(`Budget: ${inr(state.trip.budget_per_person)} per person`);
        }
        break;
      }
      case 'choose_option': {
        const ref = String(op.option ?? '').trim().toUpperCase();
        const kind = ref[0];
        const list = kind === 'T' ? plan.getting_there : kind === 'B' ? plan.getting_back : kind === 'S' ? plan.stays : null;
        const i = refIndex(kind ?? 'X', ref);
        const chosen = list?.[i];
        if (!list || !chosen) {
          problems.push(`no option ${op.option}`);
          break;
        }
        const old = list.find((o) => o.best) ?? list[0];
        if (old === chosen) break;
        list.forEach((o) => (o.best = o === chosen));
        const pp = (plan.per_person ??= { total: 0, travel: 0, stay: 0, food: 0, local: 0 });
        const prefix = kind === 'T' ? 'Getting there' : kind === 'B' ? 'Getting back' : 'Stay';
        const booking = state.bookings.find((b) => b.title.startsWith(`${prefix} ·`));
        if (booking?.status === 'booked') big = true;
        if (kind === 'S') {
          const nights = Math.max(1, state.trip.start_date && state.trip.end_date ? daysBetween(state.trip.start_date, state.trip.end_date) : plan.nights ?? 1);
          const cost = (o: Option) => ((o.price_per_night ?? 0) * (o.rooms ?? 1) * nights) / Math.max(1, state.trip.travellers);
          const delta = Math.round(cost(chosen) - cost(old));
          pp.stay = Math.max(0, (pp.stay ?? 0) + delta);
          pp.total = Math.max(0, (pp.total ?? 0) + delta);
          if (booking && booking.status !== 'booked') booking.title = `Stay · ${chosen.name}`.slice(0, 160);
          changes.push(`Stay: ${chosen.name}${delta ? ` (${delta > 0 ? '+' : '−'}${inr(Math.abs(delta))} per person)` : ''}`);
        } else {
          const delta = Math.round((chosen.price_per_person ?? 0) - (old.price_per_person ?? 0));
          pp.travel = Math.max(0, (pp.travel ?? 0) + delta);
          pp.total = Math.max(0, (pp.total ?? 0) + delta);
          if (booking && booking.status !== 'booked') {
            booking.title = `${prefix} · ${chosen.title}`.slice(0, 160);
            if (['bus', 'train', 'flight', 'cab', 'drive'].includes(String(chosen.mode))) booking.kind = String(chosen.mode);
            booking.details = { ...booking.details, when: chosen.depart_date ? `${dayName(chosen.depart_date)}, ${chosen.depart ?? ''}`.replace(/, $/, '') : chosen.depart };
          }
          changes.push(`${prefix}: ${chosen.title}${delta ? ` (${delta > 0 ? '+' : '−'}${inr(Math.abs(delta))} per person)` : ''}`);
        }
        break;
      }
      case 'set_booking': {
        const b = state.bookings[refIndex('K', op.booking)];
        const status = op.status === 'booked' ? 'booked' : op.status === 'not_needed' ? 'not_needed' : op.status === 'to_book' ? 'to_book' : null;
        if (!b || !status) {
          problems.push(`couldn't update booking ${op.booking}`);
          break;
        }
        if (b.status === status) break;
        if (b.status === 'booked') big = true;
        b.status = status;
        b.status_source = status === 'booked' ? 'marked in chat' : null;
        if (status === 'booked') b.details = { ...b.details, booked_by: me };
        changes.push(`${b.title}: ${status === 'booked' ? 'booked' : status === 'not_needed' ? 'not needed' : 'to book'}`);
        break;
      }
      case 'add_expense': {
        const amount = Math.round(Number(op.amount) * 100) / 100;
        const payer = memberRef(op.paid_by) ?? me;
        const people = (op.split_with ?? []).map(memberRef).filter((x): x is string => !!x);
        const among = people.length ? [...new Set(people)] : members.map((m) => m.user_id);
        if (!(amount > 0 && amount < 10_000_000) || !op.title) {
          problems.push('an expense needs a title and an amount');
          break;
        }
        if (payer !== me) memberSafe = false;
        const category = ['food', 'travel', 'stay', 'activity', 'other'].includes(String(op.category)) ? String(op.category) : 'other';
        state.addExpenses.push({ title: str(op.title, 120), category, amount, paid_by: payer, split: equalSplit(amount, among, payer) });
        const payerName = members.find((m) => m.user_id === payer)?.name ?? 'someone';
        changes.push(`Expense: ${str(op.title, 60)} ${inr(amount)} paid by ${payer === me ? 'you' : payerName}${among.length > 1 ? `, split ${among.length} ways` : ''}`);
        break;
      }
      case 'remove_expense': {
        const ref = start.expenses[refIndex('E', op.expense)];
        const e = ref && state.expenses.find((x) => x.id === ref.id);
        if (!e) {
          problems.push(`no expense ${op.expense}`);
          break;
        }
        big = true;
        state.removeExpenses.push(e);
        state.expenses = state.expenses.filter((x) => x !== e);
        changes.push(`Removed expense ${e.title} ${inr(e.amount)}`);
        break;
      }
      default:
        problems.push(`unknown change ${String((op as Op).op)}`);
    }
  }
  return { state, changes, big, memberSafe: memberSafe && changes.length > 0, problems };
}
