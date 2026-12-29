import { blocked, fitPlan, limitsOf, quiet, type Row, told } from '../../functions/plan-trip/limits.ts';
const assert = (ok: unknown, msg = '') => {
  if (!ok) throw new Error(msg || 'failed');
};
const R = (id: string, o: Partial<Row> = {}): Row => ({ user_id: id, max_budget: 8000, no_limit: false, wont: [], note: null, ...o });
const plan = () => ({
  title: 'Coorg weekend',
  destination: 'Madikeri, Coorg, Karnataka',
  nights: 2,
  summary: 'A relaxed weekend in the coffee hills',
  per_person: { total: 7000, travel: 2200, stay: 3000, food: 1200, local: 600 },
  getting_there: [
    { mode: 'bus', title: 'AC sleeper bus', depart: '10:30 PM', duration: '6h', price_per_person: 1100, best: true },
    { mode: 'bus', title: 'Day bus', depart: '7:00 AM', duration: '6h', price_per_person: 700 },
    { mode: 'flight', title: 'Flight and a cab', depart: '6:00 AM', duration: '5h', price_per_person: 4500 },
  ],
  getting_back: [
    { mode: 'bus', title: 'AC sleeper bus', depart: '9:30 PM', duration: '6h', price_per_person: 1100, best: true },
    { mode: 'bus', title: 'Day bus', depart: '2:00 PM', duration: '6h', price_per_person: 700 },
  ],
  stays: [
    { name: 'Estate homestay', price_per_night: 3000, rooms: 2, best: true },
    { name: 'Simple lodge', price_per_night: 1400, rooms: 2 },
  ],
  days: [{ items: [{ title: 'Raja’s Seat', note: 'Go early to avoid the crowds' }, { title: 'Lunch', note: 'Coorg thali' }] }],
  tips: ['Carry a light jacket', 'Kept within everyone’s budget'],
  watch: ['Roads are misty at night'],
  checklist: [],
});

Deno.test('the limits are the lowest budget and everything anyone ruled out', () => {
  const l = limitsOf([R('a', { max_budget: 9000, wont: ['night'] }), R('b', { max_budget: 6000, note: ' no long walks ' }), R('c', { no_limit: true, max_budget: null, wont: ['trek', 'night'] }), R('d', { max_budget: 1000 })], ['d']);
  assert(l.cap === 6000 && l.wont.join() === 'night,trek' && l.notes.join() === 'no long walks' && l.people === 3, JSON.stringify(l));
  assert(told({ cap: null, wont: [], notes: [], people: 2 }) === undefined);
});

Deno.test('a plan that already fits stays as it is', () => {
  const p = plan();
  assert(fitPlan(p, { cap: 8000, wont: [], notes: [], people: 3 }, 4));
  assert(p.per_person.total === 7000 && p.getting_there[0].best && p.stays[0].best);
});

Deno.test('a lower limit changes as little as it can', () => {
  const p = plan();
  assert(fitPlan(p, { cap: 5500, wont: [], notes: [], people: 3 }, 4));
  // The simple lodge alone saves ₹1,600 each: both rides stay.
  assert(p.per_person.total === 5400 && p.stays[1].best && p.getting_there[0].best && p.getting_back[0].best, JSON.stringify(p.per_person));
  assert(p.per_person.stay === 1400 && p.per_person.travel === 2200, JSON.stringify(p.per_person));
});

Deno.test('nothing low enough: the cheapest, and it says so', () => {
  const p = plan();
  assert(!fitPlan(p, { cap: 3000, wont: [], notes: [], people: 3 }, 4));
  assert(p.per_person.total === 4600, JSON.stringify(p.per_person));
});

Deno.test('no overnight bus when somebody won’t take one', () => {
  const p = plan();
  assert(blocked(p.getting_there[0], ['night']) && !blocked(p.getting_there[1], ['night']) && !blocked({ mode: 'train', depart: '10 PM', duration: '9h' }, ['night']));
  assert(fitPlan(p, { cap: null, wont: ['night'], notes: [], people: 3 }, 4));
  assert(p.getting_there.every((o) => o.title !== 'AC sleeper bus') && p.getting_back[0].title === 'Day bus' && p.getting_back[0].best, JSON.stringify(p.getting_there));
});

Deno.test('only ways somebody won’t take: they stay, and it doesn’t claim to fit', () => {
  const p = plan();
  p.getting_back = [p.getting_back[0]];
  assert(!fitPlan(p, { cap: null, wont: ['night'], notes: [], people: 3 }, 4));
  assert(p.getting_back.length === 1);
});

Deno.test('the words never hint at a private answer', () => {
  const p = plan();
  p.summary = 'A weekend that fits everyone’s budget with no overnight bus';
  p.getting_there[1].note = 'Picked since someone avoids overnight travel';
  p.stays[1].note = 'Budget homestay by the river';
  quiet(p);
  const all = JSON.stringify(p);
  assert(!/everyone’s budget|someone|no overnight/i.test(all), all);
  assert(p.stays[1].note === 'Budget homestay by the river');
  assert(p.tips.length === 1 && p.watch.length === 1, JSON.stringify(p.tips));
  assert(p.days[0].items[1].note === 'Coorg thali');
});
