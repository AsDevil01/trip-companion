import { kindOfRide, rideName } from '../../functions/trip-ai/kinds.ts';
import { kindOfRide as app } from '../../../src/lib/ways.ts';
const CASES: [string, string, string, string][] = [
  ['bus', 'KSRTC Airavat Club Class AC Sleeper', '10:45 PM', 'AC sleeper bus'],
  ['bus', 'AC sleeper bus', '10:30 PM', 'AC sleeper bus'],
  ['bus', 'Non-AC seater bus', '11 PM', 'Non-AC seater bus'],
  ['bus', 'VRL Travels', '9 PM', 'Bus'],
  ['train', 'Overnight train to Mysuru, then a 3h cab', '11 PM', 'Train via Mysuru, plus a cab'],
  ['train', 'Mysuru Express + 3h cab to Madikeri', '11 PM', 'Train, plus a cab'],
  ['train', 'Overnight train', '11 PM', 'Train'],
  ['flight', 'IndiGo to Goa (Dabolim) + 2.5h cab', '6:10 AM', 'Morning flight, plus a cab'],
  ['flight', 'Morning flight to Mangaluru, then a 3h cab', '6:10 AM', 'Morning flight, plus a cab'],
  ['flight', 'IndiGo 6E 5312', '6:10 PM', 'Evening flight'],
  ['drive', 'Your own car', '6 AM', 'Your own car'],
  ['drive', 'Self-drive rental', '6 AM', 'Rented car, you drive'],
  ['cab', 'Private cab', '6 AM', 'Outstation cab'],
];
Deno.test('kinds of ride: the server says what the app says', () => {
  for (const [mode, title, depart, want] of CASES) {
    const o = { mode, title, depart };
    const [a, b] = [kindOfRide(o), app(o as never)];
    if (a !== b) throw new Error(`${title}: server "${a}", app "${b}"`);
    if (want !== a) throw new Error(`${title}: "${a}", expected "${want}"`);
  }
});
Deno.test('a real train keeps its name', () => {
  if (rideName({ mode: 'train', title: 'Vasco da Gama Express (17309)', rail: {} }) !== 'Vasco da Gama Express (17309)') throw new Error('name lost');
});
