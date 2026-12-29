import { answered, candidates, cap, clashes, costEach, countWindows, datesOk, enough, keyOf, safeWhy, statusOf, three, type Answer, type Window } from '../../functions/fit/logic.ts';
const assert = (ok: unknown, msg = '') => {
  if (!ok) throw new Error(msg || 'failed');
};
const A = (id: string, o: Partial<Answer> = {}): Answer => ({ user_id: id, max_budget: 8000, no_limit: false, free: [], dates_ok: true, dates_for: '2027-02-12/2027-02-14', wont: [], note: null, ...o });
const trip = {
  start_date: '2027-02-12',
  end_date: '2027-02-14',
  travellers: 4,
  plan: {
    per_person: { total: 6500, travel: 2200, stay: 3000 },
    getting_there: [{ mode: 'bus', title: 'AC sleeper bus', depart: '10:30 PM', duration: '6h 0m', price_per_person: 1100, best: true }, { mode: 'flight', title: 'Morning flight', depart: '7:00 AM', duration: '3h', price_per_person: 4100 }],
    getting_back: [{ mode: 'bus', title: 'AC sleeper bus', depart: '9:30 PM', duration: '6h', price_per_person: 1100, best: true }],
    stays: [{ name: 'Homestay', price_per_night: 3000, rooms: 2, best: true }],
    days: [{ items: [{ time: '5:30 AM', title: 'Sunrise trek to Tadiandamol', kind: 'activity' }] }],
  },
};

Deno.test('the server file for places is the same as the app’s', async () => {
  const [a, b] = await Promise.all(['../../functions/fit/reach.ts', '../../../src/lib/reach.ts'].map((f) => Deno.readTextFile(new URL(f, import.meta.url))));
  assert(a === b, 'copy src/lib/reach.ts to supabase/functions/fit/reach.ts');
});

Deno.test('nothing is said until enough people have answered', () => {
  assert(!enough(1, 4, 4) && !enough(2, 4, 4) && enough(3, 4, 4) && !enough(1, 1, 2) && !enough(1, 2, 2));
  // Two who joined a trip for four: each would know the other's answer. A trip for two can't do without.
  assert(!enough(2, 2, 4) && enough(2, 2, 2) && !enough(2, 2, 3));
  const s = statusOf({ trip, members: ['a', 'b', 'c', 'd'], out: [], answers: [A('a'), A('b', { max_budget: 3000 })], windows: [], bookings: [] });
  assert(!s.ready && s.budget === null && s.dates === null && s.clash.length === 0 && s.answered === 2 && s.waiting.join() === 'c,d', JSON.stringify(s));
});

Deno.test('one low budget makes it too much, without a name or a number', () => {
  const s = statusOf({ trip, members: ['a', 'b', 'c'], out: [], answers: [A('a'), A('b', { max_budget: 5000 }), A('c', { no_limit: true, max_budget: null })], windows: [], bookings: [] });
  assert(s.budget === 'over', JSON.stringify(s));
  assert(!/5000|8000|"b"/.test(JSON.stringify(s)), JSON.stringify(s));
  const all = statusOf({ trip, members: ['a', 'b', 'c'], out: [], answers: [A('a'), A('b', { max_budget: 6400 }), A('c')], windows: [], bookings: [] });
  assert(all.budget === 'fits', 'a hundred over an estimate still fits');
});

Deno.test('someone who can’t make it doesn’t hold the others back', () => {
  const s = statusOf({ trip, members: ['a', 'b', 'c', 'd'], out: ['b'], answers: [A('a'), A('b', { max_budget: 1000 }), A('c'), A('d')], windows: [], bookings: [] });
  assert(s.people === 3 && s.budget === 'fits' && s.answered === 3, JSON.stringify(s));
});

Deno.test('answers about other dates don’t count for these', () => {
  assert(!answered(A('a', { dates_for: '2027-01-01/2027-01-03' }), trip, []));
  assert(answered(A('a'), trip, []));
  const s = statusOf({ trip, members: ['a', 'b', 'c'], out: [], answers: [A('a'), A('b', { dates_ok: false }), A('c')], windows: [], bookings: [] });
  assert(s.dates === 'some', JSON.stringify(s));
});

Deno.test('the cost follows the ride the group picked', () => {
  assert(costEach(trip, []) === 6500, String(costEach(trip, [])));
  const picked = [{ title: 'Getting there · Morning flight', status: 'to_book', details: { option: trip.plan.getting_there[1] } }];
  assert(costEach(trip, picked) === 9500, String(costEach(trip, picked)));
});

Deno.test('a booked stay counts at what was paid, not at a difference from the guess', () => {
  const b = [{ title: 'Stay · A hotel', status: 'booked', amount: 16000, details: { option: { id: 'x', name: 'A hotel', price_per_night: 4000, rooms: 2 } } }];
  assert(costEach(trip, b) === 6500 - 3000 + 4000, String(costEach(trip, b)));
  const chosen = [{ title: 'Stay · A hotel', status: 'to_book', details: { option: { id: 'x', name: 'A hotel', price_per_night: 4000, rooms: 2 } } }];
  assert(costEach(trip, chosen) === 6500 - 3000 + 4000, String(costEach(trip, chosen)));
});

Deno.test('what clashes is named, not whose it is', () => {
  const c = clashes(trip, [], ['night', 'trek', 'early', 'flight']);
  assert(c.join() === 'the overnight bus,the trek,an early morning', c.join());
  assert(clashes(trip, [], ['cold', 'crowd']).length === 0);
});

const W: Window[] = [
  { start: '2027-01-23', end: '2027-01-26', label: 'Republic Day' },
  { start: '2027-01-29', end: '2027-01-31' },
  { start: '2027-02-05', end: '2027-02-07' },
];
const free = (...i: number[]) => i.map((x) => keyOf(W[x]));

Deno.test('dates: how many can make each', () => {
  const n = countWindows(W, [A('a', { free: free(0, 1) }), A('b', { free: free(0, 2) }), A('c', { free: free(0) })]).map((w) => w.free);
  assert(n.join() === '3,1,1', n.join());
});

Deno.test('trips found fit the lowest budget, the shared dates and what nobody minds', () => {
  const answers = [A('a', { free: free(0, 1), max_budget: 9000 }), A('b', { free: free(0, 2), max_budget: 6500, wont: ['night'] }), A('c', { free: free(0), no_limit: true, max_budget: null, wont: ['cold'] })];
  const list = candidates({ from: [12.97, 77.59], windows: countWindows(W, answers), answers, people: 4 });
  assert(list.length >= 3, `only ${list.length}`);
  for (const x of list) {
    assert(x.r.cost <= 6500, `${x.r.place.place} ${x.r.cost}`);
    assert(x.w.start === '2027-01-23', x.w.start);
    assert(!(x.r.ride.way === 'bus' && x.r.ride.night), `${x.r.place.place} by overnight bus`);
    assert(!x.r.place.tags.includes('cold'), x.r.place.place);
  }
  const t = three(list);
  assert(t.length === 3 && new Set(t.map((x) => x.r.place.place)).size === 3, t.map((x) => x.r.place.place).join());
  console.log(t.map((x) => `${x.r.place.place} ₹${x.r.cost} ${x.r.ride.way}`).join(' | '));
});

Deno.test('a tight budget gets a shorter trip in the same dates', () => {
  const answers = ['a', 'b', 'c'].map((u) => A(u, { free: free(0), max_budget: 4200 }));
  const list = candidates({ from: [12.97, 77.59], windows: countWindows(W, answers), answers, people: 3 });
  assert(list.length >= 3 && list.every((x) => x.r.cost <= 4200 && x.w.start === '2027-01-23' && x.w.end < '2027-01-26'), list.map((x) => `${x.r.place.place} ${x.r.cost} ${x.w.end}`).join());
});

Deno.test('ticked weekends count once the trip gets its dates from them', () => {
  const t = { ...trip, start_date: '2027-01-23', end_date: '2027-01-25' };
  const said = (f: string[], ok: boolean | null = null) => A('a', { free: f, dates_ok: ok, dates_for: null });
  assert(datesOk(said(free(0)), t, W) === true, 'a day less than what they ticked is fine');
  assert(datesOk(said(free(1)), t, W) === false, 'they ticked another weekend');
  assert(datesOk(said([], false), t, W) === false, 'none of them worked');
  assert(datesOk(said([]), t, W) === null, 'not answered');
  assert(datesOk(A('a', { dates_ok: false, dates_for: '2027-01-23/2027-01-25', free: free(0) }), t, W) === false, 'the later answer about the very dates wins');
});

Deno.test('no dates in common means no trips', () => {
  const answers = [A('a', { free: [] }), A('b', { free: [] }), A('c', { free: [] })];
  assert(candidates({ from: [12.97, 77.59], windows: countWindows(W, answers), answers, people: 3 }).length === 0);
});

Deno.test('a wish moves matching places up', () => {
  const answers = ['a', 'b', 'c'].map((u) => A(u, { free: free(0), max_budget: 9000 }));
  const list = candidates({ from: [12.97, 77.59], windows: countWindows(W, answers), answers, people: 3, wish: 'beach and cafes' });
  assert(list[0].r.place.tags.includes('beach') || list[0].r.place.theme === 'beach', list[0].r.place.place);
});

Deno.test('the reason never talks about limits', () => {
  assert(safeWhy('Fits the budget of everyone nicely', 'x') === 'x');
  assert(safeWhy('No overnight bus, since someone minds it', 'x') === 'x');
  assert(safeWhy('Quiet beaches and an easy cliff walk between them', 'x') !== 'x');
  assert(cap([A('a', { no_limit: true, max_budget: null })]) === null);
});
