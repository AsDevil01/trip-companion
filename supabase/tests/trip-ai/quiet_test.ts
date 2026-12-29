// Ordinary messages with ordinary answers: the safety net must leave every one of them exactly as the AI gave it.
import { mend } from '../../functions/trip-ai/ops.ts';
import { isQuestion, peopleAsked, travelAsked } from '../../functions/trip-ai/words.ts';
const P = 'Goa Bengaluru';
const t = (over = {}) => ({ op: 'update_item', item: 'D1.3', time: '8:00 PM', ...over });
const add = (title: string, over = {}) => ({ op: 'add_item', day: 2, title, time: '9:00 AM', kind: 'activity', ...over });
const QUIET: [string, string, Record<string, unknown>[]][] = [
  // times that read like head counts
  ['Dinner is too early, make it 8', 'Moved dinner to 8:00 PM on day 1.', [t()]],
  ['push lunch, make it 2', 'Moved lunch to 2 PM on day 2.', [t({ time: '2:00 PM' })]],
  ['the checkout is at 11, make it 10', 'Changed checkout to 10 AM.', [t()]],
  ['breakfast at 9? make it 10.', 'Updated breakfast to 10.', [t()]],
  ["it's now 5, push the beach to 6", 'Moved the beach to 6 PM.', [t()]],
  ["we'll be 2 hours late, move everything", 'Moved everything by 2 hours on day 1.', [{ op: 'replace_day', day: 1, items: [] }]],
  ['we are 10 minutes away, start dinner at 9', 'Updated dinner to 9 PM; you are now 10 minutes away.', [t()]],
  // days, money, rooms, ratings
  ['too many days, make it 3', 'Updated the trip to 3 days.', [{ op: 'set_trip', start_date: '2027-02-12', end_date: '2027-02-14' }]],
  ['make it 2 nights', 'Changed the trip to 2 nights.', [{ op: 'set_trip', start_date: '2027-02-12', end_date: '2027-02-14' }]],
  ['budget is too tight, make it 12k each', 'Budget is now 12k each.', [{ op: 'set_trip', budget_per_person: 12000 }]],
  ['make it 5 star', 'Updated the stay filters to 5 star places.', [{ op: 'set_stay_filters', sort: 'rating' }]],
  ['make it 3 rooms', 'I have set 3 rooms aside in the notes.', []],
  // only some of the group
  ['only 2 of us going for scuba on day 2', 'Added scuba for 2 on day 2. Set for 2 people.', [add('Scuba for 2')]],
  ['2 of us will skip the trek', 'Updated day 2: 2 of you skip the trek.', [t({ note: '2 skip' })]],
  ['2 people coming for dinner, book a table for 6', 'Set a table for 6 at 8 PM.', [t({ note: 'Table for 6' })]],
  ['3 people want the museum, split day 2', 'Updated day 2 so 3 people see the museum.', [{ op: 'replace_day', day: 2, items: [] }]],
  ['we are 4 couples', 'Noted: you are now 4 couples.', []],
  ['there are 3 beaches nearby, add one', 'Added one of the 3 beaches; day 2 is now fuller.', [add('Beach')]],
  // rides during the trip
  ['take a cab to the fort on day 1', 'Updated day 1: a cab to the fort at 10 AM.', [t({ note: 'By cab' })]],
  ['take a cab to the fort', 'Updated the fort visit: you now go by cab.', [t({ note: 'By cab' })]],
  ['take a cab to Baga', 'Updated: you now take a cab to Baga.', []],
  ['add a trek on day 2 and take a cab there', 'Updated the trek, with a cab there.', [add('Trek')]],
  ["add a trek on day 2 and we'll take a cab there", 'Done. Set a cab there for the trek.', [add('Trek')]],
  ['we want to take a bus to the beach from the hotel', 'Added a bus to the beach on day 2.', [add('Bus to the beach', { kind: 'travel' })]],
  ['catch the first train to the caves on day 2', 'Set the first train to the caves on day 2.', [add('Train to the caves', { kind: 'travel' })]],
  ['get a cab for tomorrow morning', 'Set a cab for tomorrow morning.', [add('Cab')]],
  ['book a cab for the airport at 6', 'Set a cab to the airport for 6 AM.', [add('Cab to the airport')]],
  ["let's drive around the island on day 2", 'Updated day 2 with a drive around the island.', [add('Drive around the island')]],
  ["let's drive to the waterfall", 'Set a drive to the waterfall.', [add('Drive to the waterfall')]],
  ['go by cab from 9 to 5', 'Set the cab from 9 to 5.', []],
  ['rent a car for day 2', 'Set a rental car for day 2.', [add('Rental car')]],
  ['reach the falls by cab', 'Updated: you now reach the falls by cab.', [t({ note: 'By cab' })]],
  ['go to the beach by cab', 'Updated: you now go to the beach by cab.', []],
  ['explore the old town by car', 'Updated: the old town is now by car.', []],
  ['get a cab', 'I have set a cab aside in the notes.', []],
  ['take the bus back to the hotel', 'Set the bus back to the hotel at 9 PM.', []],
  ['come back to the resort by cab', 'Set a cab back to the resort.', []],
  // about the journey, but nothing to change, or the AI said why not
  ['the train was late last time', 'Noted. I have updated the notes.', []],
  ["let's come back by train", "I couldn't find a train on this route. The bus is the best way back.", []],
  ["let's come back by train", 'There is no direct train from Madikeri. Shall I switch you to a train from Mysuru?', []],
  ['flight tickets are expensive', 'Flights are now cheaper on weekdays.', []],
  ['flights are too expensive, find something cheaper', 'I have now listed cheaper ways below.', []],
  ['our bus is at 9 pm, plan dinner before that', 'Set dinner for 7 PM, before your bus.', [t({ time: '7:00 PM' })]],
  ['the bus leaves at 6, move breakfast', 'Moved breakfast to 5 AM, before the bus.', [t({ time: '5:00 AM' })]],
  ['I booked the bus', 'Marked: the bus is now booked.', [{ op: 'set_booking', booking: 'K1', status: 'booked' }]],
  ['I paid 800 for the cab', 'Added ₹800 for the cab; it is now split between everyone.', [{ op: 'add_expense', title: 'Cab', amount: 800 }]],
  ['paid 1200 for 4 people', 'Added ₹1,200, set for 4 people.', [{ op: 'add_expense', title: 'Paid', amount: 1200 }]],
  ['split the cab with 3 people', 'Updated the split to 3 people.', []],
  ['remove the bus stand cafe', 'Done, the bus stand cafe is removed.', [{ op: 'remove_item', item: 'D1.1' }]],
  ['add a train museum visit on day 2', 'Added the train museum on day 2.', [add('Train museum')]],
  ['add a flight to Delhi for one of us', 'Set a flight to Delhi in the notes.', []],
  ['we want to fly to Hampi by helicopter', 'Updated the notes: you now want to fly to Hampi.', []],
  ['now 2 of us going for scuba on day 2', 'Set scuba for 2 people on day 2.', [add('Scuba')]],
  ['dinner now 2 people only', 'Set the table for 2 people.', [t({ note: 'Table for 2' })]],
  ['hum do log dinner skip karenge', 'Updated dinner: 2 of you skip it.', [t()]],
  ['the 7 of us are vegetarian', 'Set food to vegetarian for 7 people.', [{ op: 'set_trip', food: 'veg' }]],
  ['make it later, 9 is better', 'Moved dinner to 9 PM.', [t({ time: '9:00 PM' })]],
  ["we're 2 hours from the hotel, order dinner", 'Moved dinner by 2 hours.', [t()]],
  ['get me a cab back from dinner on day 2', 'Set a cab back from dinner on day 2.', [add('Cab back')]],
  ['get us a cab home after the party', 'Set a cab for after the party.', [add('Cab')]],
];
Deno.test('ordinary messages stay exactly as the AI gave them', () => {
  const bad: string[] = [];
  for (const [asked, answer, ops] of QUIET) {
    const got = mend(ops as never, isQuestion(asked) ? '' : asked, answer, 5, P);
    if (JSON.stringify(got) !== JSON.stringify(ops)) bad.push(`"${asked}" / "${answer}" → ${JSON.stringify(got.slice(ops.length))}`);
  }
  if (bad.length) throw new Error(`${bad.length} of ${QUIET.length}:\n${bad.join('\n')}`);
  console.log(`${QUIET.length} ordinary messages left alone`);
});
Deno.test('a ride nearby put into set_travel by mistake does not become the journey', () => {
  const got = mend([{ op: 'set_travel', which: 'there', title: 'Cab to the fort' }] as never, 'take a cab to the fort', 'Set a cab to the fort.', 4, P);
  if (got[0].mode) throw new Error(JSON.stringify(got));
});
// The other way round: plain asks about the group and the journey, where the answer says it is done but the list lacks it.
const LOUD: [string, string, Record<string, unknown>[], Record<string, unknown>[]][] = [
  ["We are 5 people now, and let's come back by train", "I've updated the trip for 5 people and switched the return travel to train.", [{ op: 'set_trip', travellers: 5 }], [{ op: 'set_travel', mode: 'train', which: 'back' }]],
  ['we are 6 now, go by train', "I've changed it to 6 people and switched both ways to train.", [{ op: 'set_travel', mode: 'train', which: 'both' }], [{ op: 'set_trip', travellers: 6 }]],
  ["let's come back by train", 'Switched the way back to train.', [], [{ op: 'set_travel', mode: 'train', which: 'back' }]],
  ['go by bus and come back by train', 'Set the bus there and the train back.', [], [{ op: 'set_travel', mode: 'bus', which: 'there' }, { op: 'set_travel', mode: 'train', which: 'back' }]],
  ["let's fly instead", 'Switched both ways to flights.', [], [{ op: 'set_travel', mode: 'flight', which: 'both' }]],
  ["we'll drive", 'Changed both ways to your own car.', [], [{ op: 'set_travel', mode: 'drive', which: 'both' }]],
  ['fly to Goa and take the bus back to Bengaluru', 'Updated: you now fly to Goa and take the bus back.', [], [{ op: 'set_travel', mode: 'flight', which: 'there' }, { op: 'set_travel', mode: 'bus', which: 'back' }]],
  ["we're 7, by train", 'Updated to 7 people, by train both ways.', [], [{ op: 'set_travel', mode: 'train', which: 'both' }, { op: 'set_trip', travellers: 7 }]],
  ['make it 4 people', 'Updated the group to 4 people.', [], [{ op: 'set_trip', travellers: 4 }]],
  ['there are 6 of us now', 'The group is now 6.', [], [{ op: 'set_trip', travellers: 6 }]],
  ['come back by train and drop the museum on day 2', 'Dropped the museum. Switched the way back to train.', [{ op: 'remove_item', item: 'D2.2' }], [{ op: 'set_travel', mode: 'train', which: 'back' }]],
];
Deno.test('plain asks that were claimed but left out are still made', () => {
  const bad: string[] = [];
  for (const [asked, answer, ops, want] of LOUD) {
    const got = mend(ops as never, asked, answer, 5 === want[want.length - 1].travellers ? 4 : 5, P).slice(ops.length);
    if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`"${asked}" → ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  }
  if (bad.length) throw new Error(`${bad.length} of ${LOUD.length}:\n${bad.join('\n')}`);
});
Deno.test('readings', () => {
  const p: [string, number | null][] = [['we are 5 now', 5], ['we are 5', 5], ["we'll be 6 of us", 6], ['make it 8', null], ['make it 8 people', 8], ["it's now 5", null], ['6 of us now', 6], ['2 of us going, the rest stay in', null], ['we are 2 hours late', null], ['8 people in all', 8]];
  for (const [a, b] of p) if (peopleAsked(a) !== b) throw new Error(`${a}: ${peopleAsked(a)}`);
  const w: [string, string][] = [["let's come back by train", 'train back'], ['come home by the night bus', 'bus back'], ['go by cab to the fort', ''], ['by train to Goa', 'train both'], ['by bus to Hampi', ''], ['switch to the night train', 'train both'], ['take a cab there', ''], ['return flight please', '']];
  for (const [a, b] of w) { const g = travelAsked(a, P).map((l) => `${l.mode} ${l.which}`).join(); if (g !== b) throw new Error(`${a}: ${g}`); }
});
