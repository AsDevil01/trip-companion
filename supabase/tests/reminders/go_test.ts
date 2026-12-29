import { type Go, goDue, when } from '../../functions/reminders/go.ts';
const assert = (ok: unknown, msg = '') => {
  if (!ok) throw new Error(msg || 'failed');
};
const trip = { id: 't', title: 'Coorg weekend', destination: 'Madikeri, Coorg, Karnataka' };
const people = [{ user_id: 'a', role: 'owner' }, { user_id: 'b', role: 'member' }, { user_id: 'c', role: 'member' }, { user_id: 'd', role: 'member' }];
const go = (o: Partial<Go> = {}): Go => ({ trip_id: 't', need: 3, by: '2026-12-31T15:30:00Z', state: 'asking', decided_at: null, ...o }); // Thu 9 PM IST
const at = (s: string) => Date.parse(s);

Deno.test('the day before: only people who haven’t answered', () => {
  const due = goDue(go(), trip, people, [{ user_id: 'a', yes: true }, { user_id: 'b', yes: true }, { user_id: 'c', yes: false }], ['a'], at('2026-12-31T04:30:00Z')); // 10 AM IST
  assert(due.map((d) => d.user).join() === 'b,d', JSON.stringify(due));
  assert(/your answers are missing/.test(due[0].title) && due[0].url.endsWith('/answers'), JSON.stringify(due[0]));
  assert(/2 of 3 have said yes. Answer by today at 9 PM/.test(due[1].body), due[1].body);
});
Deno.test('too early, at night, or called off: nothing', () => {
  assert(!goDue(go(), trip, people, [], [], at('2026-12-29T06:00:00Z')).length);
  assert(!goDue(go({ by: '2027-01-01T04:00:00Z' }), trip, people, [], [], at('2026-12-31T18:00:00Z')).length, 'half past eleven at night');
  assert(!goDue(go({ state: 'off' }), trip, people, [], [], at('2026-12-31T04:30:00Z')).length);
});
Deno.test('time’s up goes to planners', () => {
  const due = goDue(go(), trip, people, [{ user_id: 'a', yes: true }], ['a'], at('2026-12-31T16:00:00Z')); // 9:30 PM IST
  assert(due.length === 1 && due[0].user === 'a' && /1 of 3 said yes/.test(due[0].body), JSON.stringify(due));
  assert(goDue(go({ by: '2026-12-31T17:00:00Z' }), trip, people, [], [], at('2027-01-01T04:00:00Z')).length === 1, 'a late deadline is told in the morning');
});
Deno.test('it’s on goes to everyone who’s going, once', () => {
  const g = go({ state: 'on', decided_at: '2026-12-30T10:00:00Z' });
  const due = goDue(g, trip, people, [{ user_id: 'a', yes: true }, { user_id: 'b', yes: true }, { user_id: 'c', yes: false }], [], at('2026-12-30T10:14:00Z'));
  assert(due.map((d) => d.user).join() === 'a,b,d', JSON.stringify(due.map((d) => d.user)));
  assert(!goDue(g, trip, people, [], [], at('2026-12-30T18:00:00Z')).length);
});
Deno.test('when', () => {
  assert(when(at('2026-12-31T15:30:00Z'), at('2026-12-30T04:00:00Z')) === 'tomorrow at 9 PM');
  assert(when(at('2027-01-03T04:15:00Z'), at('2026-12-30T04:00:00Z')) === 'Sun at 9:45 AM', when(at('2027-01-03T04:15:00Z'), at('2026-12-30T04:00:00Z')));
});
