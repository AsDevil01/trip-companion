import { itemChange } from '../../functions/trip-ai/ops.ts';
const a = { time: '1:00 PM', title: 'Vegetarian lunch', kind: 'food', place: 'Madikeri', cost_per_person: 300, duration: '1h', note: '' } as any;
for (const p of [{ place: 'Hotel Mayura Valley View' }, { time: '2:00 PM' }, { title: 'Coorgi thali' }, { cost_per_person: 450 }, { cost_per_person: 0 }, { note: 'Ask for bamboo shoot curry' }, { place: 'X', duration: '2h' }, {}]) console.log(JSON.stringify(p).padEnd(46), itemChange(a, { ...a, ...p }));
