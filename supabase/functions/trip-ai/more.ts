// More ways to travel or places to stay, when the plan's own list isn't enough.
import { askAI, logCall } from './shared.ts';
import { rideName } from './kinds.ts';
import { str } from './words.ts';

/**
 * Asks the AI for more ways to travel (optionally of one mode) or more stays, not repeating the ones the plan has.
 * Returns only the new options; the caller saves them.
 */
// deno-lint-ignore no-explicit-any
export async function findMore(t: any, which: 'there' | 'back' | 'stay', mode: string | null, userId: string, deadlineMs: number) {
  const plan = t.plan ?? {};
  const listKey = which === 'stay' ? 'stays' : which === 'back' ? 'getting_back' : 'getting_there';
  const have: Record<string, unknown>[] = Array.isArray(plan[listKey]) ? plan[listKey] : [];
  if (have.length >= 10) return { listKey, fresh: [] as Record<string, unknown>[] };
  const from = which === 'back' ? t.destination : t.start_city;
  const to = which === 'back' ? t.start_city : t.destination;
  const travelItem = {
    type: 'object',
    properties: {
      mode: {
        type: 'string',
        enum: ['bus', 'train', 'flight', 'drive', 'cab'],
      },
      title: {
        type: 'string',
        description: 'The kind of ride, never a company, a train name or a number: "AC sleeper bus", "Morning flight to Mangaluru, then a 3h cab"',
      },
      depart: { type: 'string', description: 'Like "10:45 PM"' },
      arrive: { type: 'string' },
      duration: { type: 'string' },
      price_per_person: { type: 'integer', description: 'What it usually costs one person in rupees' },
      price_low: { type: 'integer', description: 'The low end of the usual price' },
      price_high: { type: 'integer', description: 'The high end of the usual price' },
      depart_date: { type: 'string', description: 'YYYY-MM-DD' },
      note: { type: 'string' },
    },
    required: ['mode', 'title', 'depart', 'arrive', 'duration', 'price_per_person', 'price_low', 'price_high', 'depart_date'],
  };
  const stayItem = {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'What kind of stay and where, never the name of a property: "Riverside homestay near Kushalnagar"' },
      kind: { type: 'string' },
      area: { type: 'string' },
      price_per_night: {
        type: 'integer',
        description: 'Per room per night in rupees',
      },
      rooms: { type: 'integer' },
      note: { type: 'string' },
    },
    required: ['name', 'kind', 'area', 'price_per_night', 'rooms'],
  };
  const moreSchema = {
    type: 'object',
    properties: {
      options: {
        type: 'array',
        items: which === 'stay' ? stayItem : travelItem,
        minItems: 3,
      },
    },
    required: ['options'],
  };
  const known = have.map((o) => (which === 'stay' ? `${o.name} (${o.kind}, ₹${o.price_per_night}/night)` : `${rideName(o)}, usually ${o.depart}`)).join('; ');
  const ask =
    which === 'stay'
      ? `Suggest 4 more kinds of place to stay in or near ${t.destination} for ${t.travellers} people, ${t.start_date} to ${t.end_date}, across price levels (simple, mid-range, nicer) and types. Not these: ${known || 'none'}. Give rooms needed for the group and typical price per room per night in rupees.`
      : `Suggest 4 more ${mode ? `ways to travel by ${mode}` : 'ways to travel'} from ${from} to ${to} for ${t.travellers} people, leaving around ${which === 'back' ? t.end_date : t.start_date}. ${mode ? `Only by ${mode}, each a different kind or at another time of day than` : 'Cover other modes, other kinds and other times of day than'} these: ${known || 'none'}. Usual price per person in rupees, low to high; an overnight journey that arrives on ${t.start_date} morning leaves the day before.`;
  const r = await askAI<{ options: Record<string, unknown>[] }>({
    task: 'chat',
    system:
      'You suggest realistic ways to travel and places to stay for an Indian trip-planning app. You can’t see today’s timetables or rooms, so describe the kind of ride or stay and never name a bus company, an airline, a train, a number or a property. Say when that kind usually leaves, how long it takes door to door and its usual price range. When the place has no airport or station, name the nearest one in the title and include the last leg ("Morning flight to Goa, then a 2.5h cab"). Give fewer when nothing else really runs on that route.',
    parts: [{ text: ask }],
    schema: moreSchema,
    maxTokens: 3000,
    temperature: 0.5,
    deadlineMs,
  });
  await logCall(userId, 'trip-ai', true, { model: r.model, ms: r.ms });
  const n = (v: unknown, hi = 500000) => Math.max(0, Math.min(hi, Math.round(Number(v) || 0)));
  const base = which === 'back' ? t.end_date : t.start_date;
  const near = (d: unknown) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && base && Math.abs(Date.parse(d) - Date.parse(base)) <= 2 * 86_400_000;
  const seen = new Set(have.map((o) => String(which === 'stay' ? o.name : `${o.title}|${o.depart}`).toLowerCase()));
  const fresh = (Array.isArray(r.data.options) ? r.data.options : [])
    .map((o) =>
      which === 'stay'
        ? {
            name: str(o.name, 100),
            kind: str(o.kind, 40),
            area: str(o.area, 80),
            price_per_night: n(o.price_per_night),
            rooms: Math.max(1, Math.min(20, n(o.rooms))) || 1,
            note: str(o.note, 200) || undefined,
            best: false,
          }
        : {
            mode: ['bus', 'train', 'flight', 'drive', 'cab'].includes(String(o.mode)) ? String(o.mode) : (mode ?? 'bus'),
            title: str(o.title, 100),
            depart: str(o.depart, 30),
            arrive: str(o.arrive, 30),
            duration: str(o.duration, 30),
            price_per_person: n(o.price_per_person),
            ...(n(o.price_low) > 0 && n(o.price_high) >= n(o.price_low) && n(o.price_high) <= n(o.price_low) * 3 ? { price_low: n(o.price_low), price_high: n(o.price_high) } : {}),
            depart_date: near(o.depart_date) ? String(o.depart_date) : (base ?? undefined),
            note: str(o.note, 200) || undefined,
            best: false,
          },
    )
    .filter((o) => {
      const k = String('name' in o ? o.name : `${o.title}|${o.depart}`).toLowerCase();
      if (!('name' in o ? o.name : o.title) || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, 10 - have.length);
  return { listKey, fresh: fresh as Record<string, unknown>[] };
}
