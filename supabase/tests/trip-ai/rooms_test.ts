import { applyOps } from '../../functions/trip-ai/ops.ts';
const is = (a: unknown, b: unknown, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };
const members = [{ user_id: 'u1', role: 'owner', name: 'Asha' }];
type Stay = { name: string; kind: string; rooms: number; price?: number };
const make = (people: number, stays: Stay[], booked = false) => ({
  trip: { title: 'Goa', start_date: '2027-02-12', end_date: '2027-02-14', travellers: people, budget_per_person: 15000, request: {}, plan: {
    destination: 'Goa', days: [], getting_there: [], getting_back: [],
    per_person: { total: 10000, travel: 4000, stay: Math.round(((stays[0].price ?? 3000) * stays[0].rooms * 2) / people), food: 2000, local: 1000 },
    stays: stays.map((s, i) => ({ name: s.name, kind: s.kind, area: 'Baga', price_per_night: s.price ?? 3000, rooms: s.rooms, best: i === 0, title: '', price_per_person: 0 })),
  } },
  bookings: [{ id: 'b', kind: 'hotel', title: `Stay · ${stays[0].name}`, status: booked ? 'booked' : 'to_book', status_source: null, details: {}, amount: null, paid_by: null }], expenses: [],
});
/** Changes the group again and again, each time from the trip as the last change left it. */
const walk = (state: ReturnType<typeof make>, sizes: number[]) => {
  const seen: number[][] = [];
  let cur = state;
  for (const n of sizes) {
    const r = applyOps(cur as never, [{ op: 'set_trip', travellers: n }], members as never, 'u1');
    cur = JSON.parse(JSON.stringify({ trip: r.state.trip, bookings: r.state.bookings, expenses: [] }));
    seen.push(cur.trip.plan.stays.map((s) => s.rooms));
  }
  return { seen, cur };
};
Deno.test('the group of the live test: two to a room all the way', () => {
  const sizes = [5, 6, 2, 4, 3, 4, 5, 3, 4, 6];
  is(walk(make(4, [{ name: 'Beach-side resort in Anjuna', kind: 'Resort', rooms: 2 }]), sizes).seen.map((x) => x[0]), sizes.map((n) => Math.ceil(n / 2)));
});
Deno.test('down to one and back up', () => is(walk(make(4, [{ name: 'A', kind: 'Hotel', rooms: 2 }]), [1, 4, 2, 4]).seen.map((x) => x[0]), [1, 2, 1, 2]));
Deno.test('planned three to a room stays three to a room', () => is(walk(make(3, [{ name: 'A', kind: 'Homestay', rooms: 1 }]), [4, 2, 3, 6, 7, 3]).seen.map((x) => x[0]), [2, 1, 1, 2, 3, 1]));
Deno.test('five in two rooms', () => is(walk(make(5, [{ name: 'A', kind: 'Hotel', rooms: 2 }]), [6, 4, 5, 7]).seen.map((x) => x[0]), [2, 2, 2, 3]));
Deno.test('a whole villa', () => is(walk(make(6, [{ name: 'Villa', kind: 'Villa', rooms: 1 }]), [5, 8, 6]).seen.map((x) => x[0]), [1, 2, 1]));
Deno.test('hostel beds: one each; a dorm for four: one dorm', () => {
  is(walk(make(4, [{ name: 'Zostel', kind: 'Hostel', rooms: 4 }]), [5, 2, 4]).seen.map((x) => x[0]), [5, 2, 4]);
  is(walk(make(4, [{ name: 'Zostel', kind: 'Hostel', rooms: 1 }]), [3, 5, 4]).seen.map((x) => x[0]), [1, 2, 1]);
});
Deno.test('planned alone, then friends join: they share', () => is(walk(make(1, [{ name: 'A', kind: 'Hotel', rooms: 1 }]), [2, 3, 4, 1]).seen.map((x) => x[0]), [1, 2, 2, 1]));
Deno.test('a trip that already crept up is put right by the next change', () => is(walk(make(4, [{ name: 'A', kind: 'Resort', rooms: 4 }]), [5, 6, 4]).seen.map((x) => x[0]), [3, 3, 2]));
Deno.test('every stay on the list, each by its own rooms', () => is(walk(make(4, [{ name: 'A', kind: 'Hotel', rooms: 2 }, { name: 'B', kind: 'Homestay', rooms: 1 }, { name: 'C', kind: 'Hostel', rooms: 4 }]), [6, 4]).seen, [[3, 2, 6], [2, 1, 4]]));
Deno.test('a booked stay keeps its rooms; the others follow the group', () => {
  const w = walk(make(4, [{ name: 'A', kind: 'Hotel', rooms: 2 }, { name: 'B', kind: 'Hotel', rooms: 2 }], true), [6, 8, 4]);
  is(w.seen, [[2, 3], [2, 4], [2, 2]]);
});
Deno.test('the cost comes back to where it was', () => {
  const start = make(4, [{ name: 'A', kind: 'Hotel', rooms: 2 }]);
  const w = walk(start, [5, 6, 2, 4]);
  const d = Math.abs(w.cur.trip.plan.per_person.stay - start.trip.plan.per_person.stay);
  if (d > 3) throw new Error(`stay per person ${start.trip.plan.per_person.stay} → ${w.cur.trip.plan.per_person.stay}`);
  is(Math.abs(w.cur.trip.plan.per_person.total - start.trip.plan.per_person.total) <= 3, true, 'total');
});
Deno.test('says the rooms it means', () => {
  const r = applyOps(make(4, [{ name: 'A', kind: 'Hotel', rooms: 2 }]) as never, [{ op: 'set_trip', travellers: 6 }], members as never, 'u1');
  is(r.changes, ['People: 4 → 6', 'Stay: 3 rooms at A']);
});
Deno.test('a stay picked by hand and booked keeps its rooms too', () => {
  const m = make(4, [{ name: 'A', kind: 'Hotel', rooms: 2 }, { name: 'B', kind: 'Hotel', rooms: 2 }]);
  m.bookings[0].title = 'Stay · B';
  (m.bookings[0] as { details: unknown }).details = { option: { name: 'B' } };
  m.bookings[0].status = 'booked';
  is(walk(m, [6, 4]).seen, [[3, 2], [2, 2]]);
});
