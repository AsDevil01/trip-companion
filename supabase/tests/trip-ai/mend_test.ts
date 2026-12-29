import { applyOps, mend } from '../../functions/trip-ai/ops.ts';
import { peopleAsked, travelAsked, wayIn } from '../../functions/trip-ai/words.ts';
const eq = (a: unknown, b: unknown, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}\n got ${JSON.stringify(a)}\nwant ${JSON.stringify(b)}`); };

Deno.test('the slip seen on 28 Dec: train written as the destination', () => {
  eq(mend([{ op: 'set_trip', travellers: 5 }, { op: 'set_travel', which: 'back', destination: 'train' }], "We are 5 people now, and let's come back by train", "I've updated the trip for 5 people and switched the return travel to train.", 4),
    [{ op: 'set_trip', travellers: 5 }, { op: 'set_travel', mode: 'train', which: 'back' }]);
});
Deno.test('a mode in any other field, or in capitals', () => {
  for (const o of [{ title: 'Train' }, { option: 'by train' }, { mode: 'TRAIN' }, { note: 'take the train back' }]) eq(mend([{ op: 'set_travel', which: 'back', ...o }], '', '', 4), [{ op: 'set_travel', mode: 'train', which: 'back' }], JSON.stringify(o));
  eq(mend([{ op: 'set_travel', mode: 'car', which: 'both' }], '', '', 4), [{ op: 'set_travel', mode: 'drive', which: 'both' }]);
});
Deno.test('nothing but the leg: the message says how', () => {
  eq(mend([{ op: 'set_travel', which: 'back' }], "let's come back by train", 'Switched the way back to train.', 4), [{ op: 'set_travel', mode: 'train', which: 'back' }]);
  eq(mend([{ op: 'set_travel', mode: 'train' }], "let's come back by train", 'Switched the way back to train.', 4), [{ op: 'set_travel', mode: 'train', which: 'back' }], 'leg filled in');
});
Deno.test('said to be done but left out of the list', () => {
  eq(mend([{ op: 'set_trip', travellers: 5 }], "We are 5 people now, and let's come back by train", "I've updated the trip for 5 people and switched the return travel to train.", 4), [{ op: 'set_trip', travellers: 5 }, { op: 'set_travel', mode: 'train', which: 'back' }]);
  eq(mend([{ op: 'set_travel', mode: 'train', which: 'both' }], 'we are 6 now, go by train', "I've changed it to 6 people and switched both ways to train.", 4), [{ op: 'set_travel', mode: 'train', which: 'both' }, { op: 'set_trip', travellers: 6 }]);
});
Deno.test('nothing is added when the answer did not claim it', () => {
  const none: [string, string][] = [
    ["let's come back by train", "I couldn't find a train on this route. The bus is the best way back."],
    ["let's come back by train", 'There is no direct train from Madikeri. Shall I switch you to a train from Mysuru?'],
    ["let's come back by train", 'Would you like a train from Mysuru or Mangaluru?'],
    ['the train was late last time', 'Noted. I have updated the notes.'],
    ['what about the bus?', 'The bus is now fuller at weekends.'],
    ['2 of us will skip the trek', 'Added a cafe stop for 2 of you. It is set for 10 AM.'],
    ['book a room for 2 people on day 2', 'I have added a room for 2 people on day 2.'],
  ];
  for (const [t, a] of none) eq(mend([], t, a, 4), [], `${t} / ${a}`);
  eq(mend([], '', "I'd suggest coming back by train; it is now faster.", 4), [], 'a question adds nothing');
});
Deno.test('one specific option, or a new place, already covers it', () => {
  eq(mend([{ op: 'choose_option', option: 'B2' }], 'come back by train', 'Switched the way back to the 6 PM train.', 4), [{ op: 'choose_option', option: 'B2' }]);
  eq(mend([{ op: 'change_place', destination: 'Goa' }], "let's go to Goa by train instead, 6 people", 'Changed the trip to Goa by train for 6 people.', 4), [{ op: 'change_place', destination: 'Goa' }, { op: 'set_travel', mode: 'train', which: 'both' }, { op: 'set_trip', travellers: 6 }]);
});
Deno.test('ways to travel in a message', () => {
  const t: [string, unknown][] = [
    ["let's come back by train", [{ mode: 'train', which: 'back' }]],
    ['go by bus and come back by train', [{ mode: 'bus', which: 'there' }, { mode: 'train', which: 'back' }]],
    ['go by train', [{ mode: 'train', which: 'both' }]],
    ["let's fly instead", [{ mode: 'flight', which: 'both' }]],
    ["we'll drive", [{ mode: 'drive', which: 'both' }]],
    ['We’ll take the overnight bus there', [{ mode: 'bus', which: 'there' }]],
    ['take a flight back', [{ mode: 'flight', which: 'back' }]],
    ['return by our own car', [{ mode: 'drive', which: 'back' }]],
    ['we are 5 now, by train', [{ mode: 'train', which: 'both' }]],
    ['the train was late last time', []], ['is there a bus stand near the hotel', []], ['add a train museum visit on day 2', []], ['book lunch near the bus stand', []], ['flight tickets are expensive', []], ['move lunch to 2 PM', []],
  ];
  for (const [a, b] of t) eq(travelAsked(a), b, a);
});
Deno.test('people in a message', () => {
  const t: [string, number | null][] = [['We are 5 people now, and let’s come back by train', 5], ['we are 5 now', 5], ["we're 6, veg food", 6], ['make it 4 people', 4], ['6 people are going', null], ['make it 2 PM', null], ['4 people can share a room?', null], ['2 of us will skip the trek', null], ['day 2 at 5', null], ['we are 40 people', null], ['now 3 of us going', 3]];
  for (const [a, b] of t) eq(peopleAsked(a), b, a);
  eq([wayIn('train'), wayIn('own car'), wayIn('bus or train'), wayIn('Gokarna'), wayIn(undefined)], ['train', 'drive', null, null, null]);
});
Deno.test('end to end: people and the way back change together, and a booked way back asks first', () => {
  const plan = { days: [{ date: '2027-02-12', label: 'a', items: [] }], per_person: { total: 100, travel: 50, stay: 50, food: 0, local: 0 }, getting_there: [{ mode: 'bus', title: 'X', price_per_person: 800, best: true }], getting_back: [{ mode: 'bus', title: 'Y', price_per_person: 800, best: true }, { mode: 'train', title: 'Z Exp', price_per_person: 500, rail: {} }], stays: [] };
  const start = { trip: { title: 'T', start_date: '2027-02-12', end_date: '2027-02-12', travellers: 4, budget_per_person: null, plan }, bookings: [{ id: 'b', kind: 'bus', title: 'Getting back · Y', status: 'booked', status_source: null, details: {}, amount: 3200, paid_by: 'u1' }], expenses: [] };
  const ops = mend([{ op: 'set_trip', travellers: 5 }, { op: 'set_travel', which: 'back', destination: 'train' }], "We are 5 people now, and let's come back by train", 'Done.', 4);
  const r = applyOps(start as never, ops, [{ user_id: 'u1', role: 'owner', name: 'A' }], 'u1');
  eq(r.problems, []); eq(r.big, true); eq(r.why, ['the way back is already booked']); eq(r.changes.some((c) => /^Getting back: Z Exp/.test(c)), true, r.changes.join(' | ')); eq(r.changes[0], 'People: 4 → 5');
});
