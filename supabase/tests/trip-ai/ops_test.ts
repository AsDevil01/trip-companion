import { applyOps, snapshot, niceTime, minutes, equalSplit } from '../../functions/trip-ai/ops.ts';
const assert = (c: unknown, m: string) => { if (!c) throw new Error(m); };
const plan = {
  destination: 'Goa', per_person: { total: 10000, travel: 4000, stay: 3000, food: 2000, local: 1000 },
  days: [
    { date: '2026-12-20', label: 'Arrive', items: [{ time: '9:00 AM', title: 'Breakfast', kind: 'food' }, { time: '1:00 PM', title: 'Lunch', kind: 'food' }, { time: '5:00 PM', title: 'Beach', kind: 'sight' }] },
    { date: '2026-12-21', label: 'North', items: [{ time: '10:00 AM', title: 'Fort', kind: 'sight' }] },
    { date: '2026-12-22', label: 'Leave', items: [] },
  ],
  getting_there: [{ mode: 'flight', title: '6E 123', price_per_person: 4000, best: true, depart_date: '2026-12-20' }, { mode: 'train', title: 'Goa Exp', price_per_person: 1500, depart_date: '2026-12-20', rail: { source: 'RailCore' } }],
  getting_back: [{ mode: 'flight', title: '6E 456', price_per_person: 4000, best: true, depart_date: '2026-12-22' }],
  stays: [{ name: 'A', kind: 'hotel', area: 'Baga', price_per_night: 3000, rooms: 2, best: true, title: '' , price_per_person: 0}, { name: 'B', kind: 'hostel', area: 'Anjuna', price_per_night: 1000, rooms: 2, title: '', price_per_person: 0 }],
};
const trip = { title: 'Goa', start_date: '2026-12-20', end_date: '2026-12-22', travellers: 4, budget_per_person: 15000, plan };
const bookings = [{ id: 'b1', kind: 'flight', title: 'Getting there · 6E 123', status: 'to_book', status_source: null, details: {}, amount: null, paid_by: null }, { id: 'b2', kind: 'hotel', title: 'Stay · A', status: 'booked', status_source: null, details: {}, amount: null, paid_by: null }];
const expenses = [{ id: 'e1', title: 'Cab', category: 'travel', amount: 900, paid_by: 'u1', split: [] }, { id: 'e2', title: 'Dinner', category: 'food', amount: 2000, paid_by: 'u2', split: [] }];
const members = [{ user_id: 'u1', role: 'owner', name: 'Asha' }, { user_id: 'u2', role: 'member', name: 'Ravi' }];
const base = { trip, bookings, expenses } as never;

Deno.test('time helpers', () => { assert(niceTime('14:00') === '2:00 PM', niceTime('14:00')); assert(minutes('12:30 am') === 30, 'midnight'); assert(niceTime('Evening') === 'Evening', 'text'); });
Deno.test('split adds up', () => { const s = equalSplit(100, ['a','b','c'], 'b'); assert(Math.abs(s.reduce((x, y) => x + y.share, 0) - 100) < 1e-9, 'sum'); assert(s.find(x=>x.user_id==='b')!.share === 33.34, 'payer gets extra'); });
Deno.test('move by original ref after a removal', () => {
  const r = applyOps(base, [{ op: 'remove_item', item: 'D1.1' }, { op: 'move_item', item: 'D1.3', to_day: 2, time: '4 pm' }], members as never, 'u1');
  assert(r.problems.length === 0, r.problems.join());
  assert(r.state.trip.plan.days[0].items.map((i: {title:string}) => i.title).join() === 'Lunch', 'day1');
  assert(r.state.trip.plan.days[1].items.map((i: {title:string}) => i.title).join() === 'Fort,Beach', 'day2 sorted');
  assert(!r.big, 'small'); assert(trip.plan.days[0].items.length === 3, 'original untouched');
});
Deno.test('update item resorts', () => {
  const r = applyOps(base, [{ op: 'update_item', item: 'D1.3', time: '8 am' }], members as never, 'u1');
  assert(r.state.trip.plan.days[0].items[0].title === 'Beach', 'sorted first');
});
Deno.test('choose cheaper train updates cost + booking', () => {
  const r = applyOps(base, [{ op: 'choose_option', option: 'T2' }], members as never, 'u1');
  assert(r.state.trip.plan.per_person.total === 7500, String(r.state.trip.plan.per_person.total));
  assert(r.state.bookings[0].title === 'Getting there · Goa Exp' && r.state.bookings[0].kind === 'train', r.state.bookings[0].title);
  assert(!r.big, 'not big');
});
Deno.test('switching booked stay is big', () => {
  const r = applyOps(base, [{ op: 'choose_option', option: 'S2' }], members as never, 'u1');
  assert(r.big, 'big'); assert(r.state.bookings[1].title === 'Stay · B' && r.state.bookings[1].status === 'to_book', 'new pick, to book'); assert(/you'd booked A: cancel it/.test(r.changes[0]), r.changes[0]);
  assert(r.state.trip.plan.per_person.stay === 3000 - 2000, String(r.state.trip.plan.per_person.stay)); // (1000-3000)*2*2/4
});
Deno.test('date shift extends', () => {
  const r = applyOps(base, [{ op: 'set_trip', start_date: '2026-12-27', end_date: '2026-12-30' }], members as never, 'u1');
  const d = r.state.trip.plan.days; assert(d.length === 4 && d[0].date === '2026-12-27' && d[3].date === '2026-12-30', JSON.stringify(d.map((x: {date:string})=>x.date)));
  assert(r.big, 'big'); assert(r.state.trip.plan.getting_back[0].depart_date === '2026-12-30', r.state.trip.plan.getting_back[0].depart_date); assert(r.changes.includes('Booked for the old dates: Stay. Change or cancel it.'), r.changes.join(' | '));
});
Deno.test('shorter trip drops days', () => {
  const r = applyOps(base, [{ op: 'set_trip', start_date: '2026-12-20', end_date: '2026-12-21' }], members as never, 'u1');
  assert(r.state.trip.plan.days.length === 2, 'len'); assert(r.state.trip.plan.getting_back[0].depart_date === '2026-12-21', 'back clamped');
});
Deno.test('expense: member adding own is member-safe; for others is not', () => {
  const a = applyOps(base, [{ op: 'add_expense', title: 'Lunch', amount: 1200, category: 'food' }], members as never, 'u2');
  assert(a.memberSafe && a.state.addExpenses[0].paid_by === 'u2' && a.state.addExpenses[0].split.length === 2, 'own');
  const b = applyOps(base, [{ op: 'add_expense', title: 'Lunch', amount: 1200, paid_by: 'M1' }], members as never, 'u2');
  assert(!b.memberSafe, 'other');
});
Deno.test('remove expenses by original refs', () => {
  const r = applyOps(base, [{ op: 'remove_expense', expense: 'E1' }, { op: 'remove_expense', expense: 'E2' }], members as never, 'u1');
  assert(r.state.removeExpenses.map(e => e.id).join() === 'e1,e2', r.state.removeExpenses.map(e=>e.id).join()); assert(r.big, 'big');
});
Deno.test('bad refs are problems', () => {
  const r = applyOps(base, [{ op: 'remove_item', item: 'D9.1' }, { op: 'add_item', day: 7, title: 'x' }], members as never, 'u1');
  assert(r.changes.length === 0 && r.problems.length === 2 && !r.memberSafe, 'problems');
});
Deno.test('snapshot', () => { const s = snapshot({ trip: trip as never, bookings: bookings as never, expenses: expenses as never, members: members as never, me: 'u2' }); assert(s.includes('D1.3 5:00 PM Beach') && s.includes('T2 train') && s.includes('← the person asking'), s); });

const T = (o: Record<string, unknown>) => ({ trip, bookings: [{ ...bookings[0], ...o }, bookings[1]], expenses }) as never;
Deno.test('longer trip: the way back moves to the new last day', () => {
  const r = applyOps(base, [{ op: 'set_trip', end_date: '2026-12-23' }], members as never, 'u1');
  assert(r.state.trip.plan.getting_back[0].depart_date === '2026-12-23', r.state.trip.plan.getting_back[0].depart_date);
  assert(r.state.trip.plan.getting_there[0].depart_date === '2026-12-20', 'there stays');
});
Deno.test('a ticket already bought is cleared when the way there changes, and what was paid leaves the booking', () => {
  const r = applyOps(T({ status: 'booked', amount: 16000, paid_by: 'u1', details: { ticket: { operator: 'IndiGo' }, booked_by: 'u1', when: 'x' } }), [{ op: 'choose_option', option: 'T2' }], members as never, 'u1');
  const b = r.state.bookings[0];
  assert(b.status === 'to_book' && b.amount === null && b.paid_by === null && !b.details.ticket && !b.details.booked_by, JSON.stringify(b));
  assert(b.details.replaced === 'Getting there · 6E 123', JSON.stringify(b.details));
});
Deno.test('a bus picked by hand counts as the current one', () => {
  const s = T({ details: { option: { mode: 'train', title: 'Goa Exp', price_per_person: 1500, depart_date: '2026-12-01' } } });
  const snap = snapshot({ ...(s as object), members, me: 'u1' } as never);
  assert(/T2 train: Goa Exp.*\(timetable\) \(chosen\)/.test(snap) && /T1 flight: Flight, usually/.test(snap) && !/T1 .*\(chosen\)/.test(snap), snap);
  assert(/Cost per person: ₹7,500 \(travel ₹1,500, stay ₹3,000/.test(snap), snap.split('\n').slice(0, 3).join(' / '));
  // back to the plan's own pick: the hand pick goes, the total is the plan's again
  const r = applyOps(s, [{ op: 'choose_option', option: 'T1' }], members as never, 'u1');
  assert(!r.state.bookings[0].details.option && r.state.trip.plan.per_person.total === 10000, JSON.stringify(r.state.trip.plan.per_person));
  assert(/\+₹2,500 per person/.test(r.changes[0]), r.changes[0]);
});
Deno.test('more people: booked seats are short', () => {
  const r = applyOps(T({ status: 'booked' }), [{ op: 'set_trip', travellers: 6 }], members as never, 'u1');
  assert(r.changes.includes('Getting there is booked for 4: book 2 more'), r.changes.join(' | '));
});
Deno.test('old place bookings: skipped when choosing, can be marked cancelled', () => {
  const old = { ...bookings[0], id: 'b0', title: 'Getting there · Old bus', status: 'not_needed', details: { old: { label: 'for Coorg', of: 'Coorg, Karnataka' } } };
  const s = { trip, bookings: [old, ...bookings], expenses } as never;
  assert(/K1 Getting there · Old bus: booked for Coorg, before the plan changed/.test(snapshot({ ...(s as object), members, me: 'u1' } as never)), 'snapshot');
  const r = applyOps(s, [{ op: 'choose_option', option: 'T2' }], members as never, 'u1');
  assert(r.state.bookings[0].title === 'Getting there · Old bus' && r.state.bookings[1].title === 'Getting there · Goa Exp', r.state.bookings.map((b) => b.title).join());
  const c = applyOps(s, [{ op: 'set_booking', booking: 'K1', status: 'not_needed' }], members as never, 'u1');
  assert((c.state.bookings[0].details.old as { cancelled?: boolean }).cancelled === true && !c.big, JSON.stringify(c.state.bookings[0]));
});
Deno.test('asking for what the trip already is counts as unchanged, not as a failure', () => {
  const r = applyOps(base, [{ op: 'choose_option', option: 'T1' }, { op: 'set_booking', booking: 'K2', status: 'booked' }], members as never, 'u1');
  assert(!r.changes.length && !r.problems.length && r.unchanged === 2, JSON.stringify([r.changes, r.problems, r.unchanged]));
});
Deno.test('a guessed bus is a kind of ride everywhere, never a company', () => {
  const plan2 = { ...plan, getting_there: [{ mode: 'flight', title: '6E 123', depart: '6:00 AM', price_per_person: 4000, best: true }, { mode: 'bus', title: 'KSRTC Airavat Club Class AC Sleeper', depart: '10:30 PM', arrive: '4:30 AM', price_per_person: 1100, price_low: 900, price_high: 1300 }] };
  const s = { trip: { ...trip, plan: plan2 }, bookings, expenses } as never;
  const snap = snapshot({ ...(s as object), members, me: 'u1' } as never);
  assert(/T2 bus: AC sleeper bus, usually 10:30 PM→4:30 AM, ₹900–₹1,300\/person/.test(snap) && !/KSRTC|Airavat|6E/.test(snap.split('Bookings:')[0]), snap);
  const r = applyOps(s, [{ op: 'choose_option', option: 'T2' }], members as never, 'u1');
  assert(r.state.bookings[0].title === 'Getting there · AC sleeper bus' && /^Getting there: AC sleeper bus/.test(r.changes[0]), r.changes[0]);
});
Deno.test('who is in, and a trip with no plan yet', () => {
  const go = { need: 3, by: '2030-01-03T15:30:00Z', state: 'asking', yes: [{ user_id: 'u1', yes: true }] };
  const snap = snapshot({ trip: { ...trip, start_date: null, end_date: null, plan: null }, bookings: [], expenses: [], members, me: 'u1', go } as never);
  assert(/NO PLAN YET/.test(snap) && /no dates yet/.test(snap), snap);
  assert(/Who's in: 1 of the 3 needed have said yes \(Asha\)\. Open until Thu, 3 Jan, 9:00 PM\. No answer yet: Ravi\./.test(snap), snap);
});
