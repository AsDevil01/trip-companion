// Reminders for a trip that needs a number of people to say yes by a deadline: a nudge the day before to whoever hasn't
// answered, word to the planners when time is up, and "It's on!" to everyone. Plain sums, so they can be tested.
export type Go = { trip_id: string; need: number; by: string; state: 'asking' | 'on' | 'off'; decided_at: string | null };
export type GoDue = { user: string; ref: string; title: string; body: string; url: string };
type Trip = { id: string; title: string; destination: string | null };
type Person = { user_id: string; role: string };
type Yes = { user_id: string; yes: boolean };

const HOUR = 3600_000;
const IST = 330 * 60_000;
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** "9 PM", "9:30 PM" in India. */
const time = (ms: number) => {
  const d = new Date(ms + IST);
  const [h, m] = [d.getUTCHours(), d.getUTCMinutes()];
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
};
const dayOf = (ms: number) => new Date(ms + IST).toISOString().slice(0, 10);
/** "today at 9 PM", "tomorrow at 9 PM", "Thu at 9 PM". */
export function when(at: number, now: number): string {
  const gap = Math.round((Date.parse(dayOf(at)) - Date.parse(dayOf(now))) / 86_400_000);
  return `${gap === 0 ? 'today' : gap === 1 ? 'tomorrow' : DAY[new Date(at + IST).getUTCDay()]} at ${time(at)}`;
}

/** What's due now. `done` are the people whose private answers are in. */
export function goDue(go: Go, trip: Trip, people: Person[], yes: Yes[], done: string[], now: number): GoDue[] {
  const by = Date.parse(go.by);
  const name = (trip.destination ?? trip.title).split(',')[0].trim();
  const url = `/trip/${trip.id}`;
  const said = new Map(yes.map((y) => [y.user_id, y.yes]));
  const n = people.filter((p) => said.get(p.user_id)).length;
  const mins = new Date(now + IST).getUTCHours() * 60 + new Date(now + IST).getUTCMinutes();
  // Nobody wants a buzz about this at night.
  const awake = mins >= 9 * 60 && mins < 22 * 60;
  if (go.state === 'on') {
    const at = Date.parse(go.decided_at ?? '');
    if (!at || now - at > 3 * HOUR || now < at) return [];
    return people.filter((p) => said.get(p.user_id) !== false).map((p) => ({ user: p.user_id, ref: `on-${go.decided_at}`, title: `It’s on: ${name}`, body: `${n} people said yes. See the plan and what’s left to book.`, url }));
  }
  if (go.state !== 'asking' || !awake) return [];
  const left = by - now;
  if (left > 0 && left <= 24 * HOUR && left > HOUR / 2) {
    return people
      .filter((p) => said.get(p.user_id) !== false && (said.get(p.user_id) === undefined || !done.includes(p.user_id)))
      .map((p) => ({
        user: p.user_id,
        ref: `ask-${go.by}`,
        title: said.get(p.user_id) ? `${name}: your answers are missing` : `Are you in for ${name}?`,
        body: said.get(p.user_id) ? `Dates, budget and what you won’t do, by ${when(by, now)}. Only you see them.` : `${n} of ${go.need} have said yes. Answer by ${when(by, now)}.`,
        url: said.get(p.user_id) ? `${url}/answers` : url,
      }));
  }
  if (left <= 0 && left > -18 * HOUR) {
    return people
      .filter((p) => p.role === 'owner' || p.role === 'planner')
      .map((p) => ({ user: p.user_id, ref: `up-${go.by}`, title: `Time’s up for ${name}`, body: `${n} of ${go.need} said yes. Give it more time, go with who’s in, or call it off.`, url }));
  }
  return [];
}
