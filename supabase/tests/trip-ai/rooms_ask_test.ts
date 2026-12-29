import { applyOps, mend } from '../../functions/trip-ai/ops.ts';
import { claimsDone, isThanks } from '../../functions/trip-ai/words.ts';
const eq = (a: unknown, b: unknown, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}\n got ${JSON.stringify(a)}\nwant ${JSON.stringify(b)}`); };
const members = [{ user_id: 'u1', role: 'owner', name: 'A' }];
const trip = (people: number, rooms: number, booked = false) => ({
  trip: { title: 'T', start_date: '2027-02-12', end_date: '2027-02-14', travellers: people, budget_per_person: null, request: {}, plan: { days: [], getting_there: [], getting_back: [], per_person: { total: 6000, travel: 1200, stay: Math.round((3000 * rooms * 2) / people), food: 1200, local: 600 }, stays: [{ name: 'A', kind: 'Hotel', area: 'B', price_per_night: 3000, rooms, best: true }, { name: 'C', kind: 'Homestay', area: 'B', price_per_night: 2000, rooms }] } },
  bookings: [{ id: 'b', kind: 'hotel', title: 'Stay · A', status: booked ? 'booked' : 'to_book', status_source: null, details: {}, amount: null, paid_by: null }], expenses: [],
});
const run = (t: ReturnType<typeof trip>, op: Record<string, unknown>) => applyOps(t as never, [{ op: 'set_trip', ...op }] as never, members, 'u1');
Deno.test('asking for a number of rooms', () => {
  const r = run(trip(4, 4), { rooms: 2 });
  eq(r.changes, ['Stay: 2 rooms at A (−₹3,000 per person)']); eq(r.state.trip.plan.stays.map((s) => s.rooms), [2, 2]); eq(r.state.trip.plan.per_person.stay, 3000); eq(r.problems, []);
  eq(run(trip(4, 2), { rooms: 3 }).changes, ['Stay: 3 rooms at A (+₹1,500 per person)']);
  eq(run(trip(4, 2), { rooms: 1 }).changes, ['Stay: 1 room at A (−₹1,500 per person)']);
});
Deno.test('the same number: nothing to do, nothing wrong', () => { const r = run(trip(4, 2), { rooms: 2 }); eq([r.changes, r.problems, r.unchanged], [[], [], 1]); });
Deno.test('people and rooms together', () => {
  eq(run(trip(4, 2), { travellers: 6, rooms: 2 }).changes, ['People: 4 → 6', 'Stay: 2 rooms at A (−₹1,000 per person)']);
  eq(run(trip(4, 2), { travellers: 6, rooms: 3 }).changes, ['People: 4 → 6', 'Stay: 3 rooms at A']);
});
Deno.test('later changes of the group keep to it', () => {
  const r = run(trip(4, 2), { rooms: 4 });
  const again = applyOps(JSON.parse(JSON.stringify({ trip: r.state.trip, bookings: r.state.bookings, expenses: [] })) as never, [{ op: 'set_trip', travellers: 5 }], members, 'u1');
  eq(again.state.trip.plan.stays[0].rooms, 5, 'a room each stays a room each');
});
Deno.test('more rooms than people, none, or a booked stay', () => {
  eq(run(trip(4, 2), { rooms: 9 }).problems, ["can't stay in 9 rooms"]); eq(run(trip(4, 2), { rooms: 0 }).problems, ["can't stay in 0 rooms"]);
  const r = run(trip(4, 2, true), { rooms: 3 }); eq(r.changes, ['Stay is booked with 2 rooms: ask A to make it 3']); eq(r.state.trip.plan.stays[0].rooms, 2);
});
Deno.test('an answer that claims a change', () => {
  for (const a of ["I've updated the stay requirement to 2 rooms.", 'Moved lunch to 2 PM on day 2.', 'Done! I’ve switched it.', 'Sure, I have added it to the plan.', 'Great.\nUpdated your budget.', "I've undone the last change.", 'Cancelled the trek.']) eq(claimsDone(a), true, a);
  for (const a of ["I'd suggest a cafe near the fort.", "I've already moved it to 2 PM.", 'The fort opens at 9 AM; set aside two hours.', 'You can add it from the Days tab.', "I've suggested a change for a planner to apply.", 'Added charges may apply at the gate? Check first.'.replace('Added charges', 'Extra charges'), "I can't change who is in the trip.", 'Light woollens and a rain jacket.']) eq(claimsDone(a), false, a);
  for (const t of ['thanks', 'ok great', 'Thank you!', 'super 👍', 'theek hai']) eq(isThanks(t), true, t);
  for (const t of ['thanks, make it 2 rooms', 'ok move lunch', 'great, now add a trek']) eq(isThanks(t), false, t);
});
Deno.test('rooms on a new place are left for the new plan', () => {
  const ops = mend([{ op: 'change_place', destination: 'Gokarna', rooms: 2 }] as never, "let's go to Gokarna instead, 2 rooms", 'Making a new plan.', 4, 'Goa Bengaluru');
  const r = applyOps(trip(4, 2) as never, ops, members, 'u1'); eq(r.replan, { destination: 'Gokarna' }); eq(r.problems, ['rooms can be set once the new plan is ready']);
});
