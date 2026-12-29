import { applyOps, mend } from '../../functions/trip-ai/ops.ts';
const eq = (a: unknown, b: unknown, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}\n got ${JSON.stringify(a)}\nwant ${JSON.stringify(b)}`); };
const P = 'Goa Bengaluru';
const all3 = "let's go to Gokarna instead, 5 of us, and by train";
const full = [{ op: 'change_place', destination: 'Gokarna' }, { op: 'set_travel', mode: 'train', which: 'both' }, { op: 'set_trip', travellers: 5 }];
const sorted = (ops: unknown[]) => [...ops].map((o) => JSON.stringify(o)).sort();
const same = (got: unknown[], want: unknown[], m: string) => eq(sorted(got), sorted(want), m);
Deno.test('place, people and travel in one message: whatever the AI leaves out is still made', () => {
  same(mend([{ op: 'change_place', destination: 'Gokarna' }] as never, all3, "I'm making a new plan for Gokarna.", 4, P), full, 'only the place, nothing said');
  same(mend([{ op: 'change_place', destination: 'Gokarna' }] as never, all3, "I'm making a new plan for Gokarna for 5 people, travelling by train.", 4, P), full, 'only the place, all of it said');
  same(mend([{ op: 'change_place', destination: 'Gokarna', travellers: 5, mode: 'train' }] as never, all3, 'Making a new plan.', 4, P), [full[0], { op: 'set_trip', travellers: 5 }, { op: 'set_travel', mode: 'train', which: 'both' }], 'all on one change');
  same(mend([{ op: 'change_place', destination: 'Gokarna' }, { op: 'set_trip', travellers: 5 }, { op: 'set_travel', mode: 'train', which: 'both' }] as never, all3, 'Making a new plan.', 4, P), full, 'done right: untouched');
  same(mend([{ op: 'set_trip', travellers: 5, destination: 'Gokarna' }] as never, all3, 'Making a new plan for Gokarna.', 4, P), full, 'the place on set_trip');
});
Deno.test('the place in the wrong field', () => {
  same(mend([{ op: 'change_place', place: 'Gokarna' }] as never, "let's go to Gokarna instead", 'Making a new plan for Gokarna.', 4, P), [{ op: 'change_place', destination: 'Gokarna' }], 'place');
  same(mend([{ op: 'change_place', title: 'Gokarna' }] as never, 'ab Gokarna chalte hain', 'Making a new plan for Gokarna.', 4, P), [{ op: 'change_place', destination: 'Gokarna' }], 'title, Hinglish');
  same(mend([{ op: 'change_place', place: 'Pune' }] as never, "we're starting from Pune now", 'Making a new plan from Pune.', 4, P), [{ op: 'change_place', start_city: 'Pune' }], 'start city');
  same(mend([{ op: 'set_trip', start_city: 'Pune' }] as never, "we're starting from Pune now", 'Making a new plan from Pune.', 4, P), [{ op: 'set_trip' }, { op: 'change_place', start_city: 'Pune' }], 'start city on set_trip');
});
Deno.test('a new plan it says it is making, with nothing in the list', () => {
  same(mend([] as never, "let's go to Gokarna instead", "I'm making a new plan for Gokarna.", 4, P), [{ op: 'change_place', destination: 'Gokarna' }], 'place');
  same(mend([] as never, all3, "I'm making a new plan for Gokarna for 5 people, travelling by train.", 4, P), full, 'all three');
  same(mend([] as never, "we're starting from Pune now", "I'm making a new plan from Pune.", 4, P), [{ op: 'change_place', start_city: 'Pune' }], 'start city');
  const none: [string, string][] = [
    ['do something new on Monday', "I'm making a new plan for Monday."],
    ['make a new plan for day 2 in Baga', "Here's a new plan for Baga on day 2."],
    ['make a new plan for Baga on day 2', "I'm making a new plan for Baga."],
    ['plan it again', "I'm making a new plan for Goa."],
    ['the plan is boring', "I'm making a new plan for Palolem."],
    ['how about Gokarna', 'A plan for Gokarna would need two more hours by road.'],
  ];
  for (const [asked, answer] of none) eq(mend([] as never, asked, answer, 4, P), [], `${asked} / ${answer}`);
  eq(mend([] as never, '', "I'm making a new plan for Gokarna.", 4, P), [], 'a question');
});
Deno.test('what stays as it is', () => {
  const t: [string, string, Record<string, unknown>[]][] = [
    // the place the trip already goes to, or one nobody typed
    ['we are 5 now', 'Updated the trip to Goa for 5 people.', [{ op: 'set_trip', travellers: 5, destination: 'Goa' }]],
    ['make it veg', 'Set food to vegetarian.', [{ op: 'set_trip', food: 'veg', destination: 'Gokarna' }]],
    // the answer says there is none
    ["let's go to Leh instead, by train", 'Making a new plan for Leh. There are no trains to Leh, so it will be a flight.', [{ op: 'change_place', destination: 'Leh' }]],
    ["let's go to Gokarna instead, by train", "Making a new plan for Gokarna. I couldn't use a train on that route.", [{ op: 'change_place', destination: 'Gokarna' }]],
    // one place, nothing else asked
    ["let's go to Gokarna instead", 'Making a new plan for Gokarna for 4 people.', [{ op: 'change_place', destination: 'Gokarna' }]],
    ['actually Hampi would be nicer, same dates', 'Making a new plan for Hampi.', [{ op: 'change_place', destination: 'Hampi' }]],
    ["let's go to Gokarna instead, and take a cab to the beach on day 2", 'Making a new plan for Gokarna.', [{ op: 'change_place', destination: 'Gokarna' }]],
    // a stop named on the wrong change, with no word about moving the trip
    ['we are 5 now, add Baga beach on day 2', 'Updated the trip for 5 people and added Baga beach.', [{ op: 'set_trip', travellers: 5, destination: 'Baga' }]],
    // some of the group, in a message that moves the trip
    ["let's go to Gokarna instead, 2 people can share a cab from the station", 'Making a new plan for Gokarna.', [{ op: 'change_place', destination: 'Gokarna' }]],
    ["let's go to Gokarna instead, 2 of us want to surf", 'Making a new plan for Gokarna.', [{ op: 'change_place', destination: 'Gokarna' }]],
    // a new name, not a new place
    ['rename the trip to Baga Bash', 'Renamed the trip.', [{ op: 'set_trip', trip_title: 'Baga Bash', destination: 'Baga' }]],
    // a stop, not the trip
    ['add Gokarna on day 2', 'Added Gokarna on day 2.', [{ op: 'add_item', day: 2, title: 'Gokarna', time: '9:00 AM', kind: 'sight', place: 'Gokarna' }]],
  ];
  for (const [asked, answer, ops] of t) eq(mend(ops as never, asked, answer, 4, P), ops, `${asked} / ${answer}`);
});
Deno.test('a question about another place adds nothing', () => {
  eq(mend([{ op: 'change_place', destination: 'Gokarna' }] as never, '', 'Gokarna is quieter; 5 people by train is easy.', 4, P), [{ op: 'change_place', destination: 'Gokarna' }]);
  eq(mend([{ op: 'change_place', place: 'Gokarna' }] as never, '', 'Gokarna is quieter.', 4, P), [{ op: 'change_place' }]);
});
const day = (date: string) => ({ date, label: 'a', items: [] });
const trip = (booked = false) => ({
  trip: { title: 'T', start_date: '2027-02-12', end_date: '2027-02-14', travellers: 4, budget_per_person: 6000, request: { modes: ['bus'], travellers: 4 }, plan: { days: [day('2027-02-12'), day('2027-02-13'), day('2027-02-14')], per_person: { total: 6000, travel: 1200, stay: 3000, food: 1200, local: 600 },
    getting_there: [{ mode: 'bus', title: 'X', price_per_person: 600, best: true }], getting_back: [{ mode: 'bus', title: 'Y', price_per_person: 600, best: true }, { mode: 'train', title: 'Z', price_per_person: 500 }], stays: [{ name: 'A', kind: 'Hotel', area: 'B', price_per_night: 3000, rooms: 2, best: true }] } },
  bookings: [{ id: 'b', kind: 'bus', title: 'Getting back · Y', status: booked ? 'booked' : 'to_book', status_source: null, details: {}, amount: null, paid_by: null }], expenses: [],
});
const members = [{ user_id: 'u1', role: 'owner', name: 'A' }];
Deno.test('a trip that moves: the rest is noted for the new plan, nothing is looked for at the old place', () => {
  for (const booked of [false, true]) {
    const r = applyOps(trip(booked) as never, full as never, members, 'u1');
    eq(r.changes, ['People: 4 → 5', 'Travel: by train'], `booked ${booked}`);
    eq(r.needMore, []); eq(r.big, false, 'goes straight in'); eq(r.problems, []);
    eq(r.replan, { destination: 'Gokarna' }); eq([r.state.trip.travellers, r.state.trip.request!.modes], [5, ['train']]);
    eq(r.state.bookings[0].status, booked ? 'booked' : 'to_book', 'bookings are left for the new plan to sort out');
  }
});
Deno.test('new dates with a new place go straight in too, even with something booked', () => {
  const r = applyOps(trip(true) as never, [{ op: 'change_place', destination: 'Gokarna' }, { op: 'set_trip', start_date: '2027-02-19', end_date: '2027-02-21', budget_per_person: 8000, food: 'veg', travellers: 6 }] as never, members, 'u1');
  eq(r.big, false); eq([r.state.trip.start_date, r.state.trip.end_date, r.state.trip.travellers, r.state.trip.budget_per_person, r.state.trip.request!.food], ['2027-02-19', '2027-02-21', 6, 8000, 'veg']);
  eq(r.changes, ['Dates: Fri, 19 Feb → Sun, 21 Feb', 'People: 4 → 6', 'Budget: ₹8,000 per person', 'Food: vegetarian']);
});
Deno.test('two ways to travel with a new place', () => {
  const r = applyOps(trip() as never, [{ op: 'change_place', destination: 'Gokarna' }, { op: 'set_travel', mode: 'bus', which: 'there' }, { op: 'set_travel', mode: 'train', which: 'back' }] as never, members, 'u1');
  eq([r.state.trip.request!.modes, r.changes], [['bus', 'train'], ['Travel: by bus and train']]);
});
Deno.test('without a new place everything works as before', () => {
  const r = applyOps(trip(true) as never, [{ op: 'set_trip', travellers: 5 }, { op: 'set_travel', mode: 'train', which: 'back' }] as never, members, 'u1');
  eq(r.big, true); eq(r.why, ['the way back is already booked']); eq(r.changes[0], 'People: 4 → 5'); eq(r.changes.some((c) => /^Stay: 3 rooms/.test(c)), true, r.changes.join(' | '));
});
