// The leave planner: which days off go furthest, and what a break is worth.
import { bestBreak, breakName, breaksFor, holidayBreaks, measure, tripsFor } from '../../../src/lib/leaves.ts';

const assert = (ok: unknown, msg = '') => {
  if (!ok) throw new Error(msg || 'failed');
};
const assertEquals = (a: unknown, b: unknown, msg = '') => assert(JSON.stringify(a) === JSON.stringify(b), `${msg} ${JSON.stringify(a)} is not ${JSON.stringify(b)}`);
const TODAY = '2026-12-29';
const find = (n: number, start: string) => breaksFor(n, TODAY).find((b) => b.start === start);

Deno.test('the best of 2027: five days for one leave, nine for three', () => {
  const april = find(1, '2027-04-15');
  assertEquals([april?.end, april?.days, breakName(april!)], ['2027-04-19', 5, 'Ram Navami and Mahavir Jayanti']);
  const march = find(3, '2027-03-20');
  assertEquals([march?.end, march?.days, breakName(march!)], ['2027-03-28', 9, 'Holi and Good Friday']);
});

Deno.test('every break costs exactly the leaves asked for, and never stops short of a free day', () => {
  for (let n = 0; n <= 6; n++)
    for (const b of breaksFor(n, TODAY)) {
      assertEquals(b.leaves, n, `${n}: ${b.start}`);
      assert(b.start > TODAY);
      assertEquals(measure(b.start, b.end), b);
    }
});

Deno.test('no two breaks around holidays share a day', () => {
  for (let n = 0; n <= 5; n++) {
    const l = breaksFor(n, TODAY).filter((b) => b.holidays.length);
    for (let i = 1; i < l.length; i++) assert(l[i].start > l[i - 1].end, `${n}: ${l[i - 1].start} and ${l[i].start}`);
  }
});

Deno.test('plain weekends run from the leave to Sunday, and a holiday on a Saturday gives nobody a day', () => {
  const plain = breaksFor(1, TODAY).filter((b) => !b.holidays.length);
  assertEquals(plain.map((b) => [b.start, b.end]), [['2027-01-08', '2027-01-10'], ['2027-01-15', '2027-01-17']]);
  assertEquals(measure('2027-10-01', '2027-10-03').holidays, []);
});

Deno.test('Home shows each holiday once, with one leave at most when that helps', () => {
  const l = holidayBreaks(TODAY, 6);
  assertEquals(l[0].start, '2027-01-01');
  assertEquals([l[1].start, l[1].end, l[1].leaves], ['2027-01-23', '2027-01-26', 1]);
  assertEquals(new Set(l.map((b) => b.start)).size, l.length);
});

Deno.test('it opens on a break that is long for its leave and near enough to plan', () => {
  assertEquals(bestBreak(breaksFor(1, TODAY), TODAY)?.start, '2027-01-23');
  assertEquals(bestBreak(breaksFor(3, TODAY), TODAY)?.start, '2027-03-20');
});

Deno.test('more leave or more money never takes a place away', () => {
  const from: [number, number] = [12.97, 77.59];
  const lit = (days: number, budget: number) => new Set(tripsFor({ from, days, month: 1 }, budget).filter((t) => t.fits).map((t) => t.place.place));
  for (const budget of [4000, 8000, 15000, 30000]) {
    let before = new Set<string>();
    for (const days of [2, 3, 4, 5, 6, 9]) {
      const now = lit(days, budget);
      for (const p of before) assert(now.has(p), `${p} lost with ${days} days and ${budget}`);
      before = now;
    }
  }
  for (const days of [3, 5]) {
    let before = new Set<string>();
    for (const budget of [3000, 6000, 9000, 20000]) {
      const now = lit(days, budget);
      for (const p of before) assert(now.has(p), `${p} lost with ${budget}`);
      before = now;
    }
  }
});

Deno.test('a trip never uses more days than there are, and says so', () => {
  for (const t of tripsFor({ from: [28.61, 77.21], days: 6, month: 3 }, 9000)) {
    assert(t.uses <= 6 && t.uses >= 1);
    assertEquals(t.fits, t.cost <= 9000);
  }
});
