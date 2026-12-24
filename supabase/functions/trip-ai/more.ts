// More ways to travel or places to stay, when the plan's own list isn't enough.
import { askAI, logCall } from './shared.ts';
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
        description: 'Operator and type, e.g. "IndiGo 6E 5312" or "KSRTC Airavat sleeper"',
      },
      depart: { type: 'string', description: 'Like "10:45 PM"' },
      arrive: { type: 'string' },
      duration: { type: 'string' },
      price_per_person: { type: 'integer' },
      depart_date: { type: 'string', description: 'YYYY-MM-DD' },
      note: { type: 'string' },
    },
    required: ['mode', 'title', 'depart', 'arrive', 'duration', 'price_per_person', 'depart_date'],
  };
  const stayItem = {
    type: 'object',
    properties: {
      name: { type: 'string' },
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
  const known = have.map((o) => (which === 'stay' ? `${o.name} (${o.kind}, ₹${o.price_per_night}/night)` : `${o.mode} ${o.title} ${o.depart}`)).join('; ');
  const ask =
    which === 'stay'
      ? `Suggest 4 more places to stay in or near ${t.destination} for ${t.travellers} people, ${t.start_date} to ${t.end_date}, across price levels (budget, mid-range, nicer) and types. Not these: ${known || 'none'}. Give rooms needed for the group and typical price per room per night in rupees.`
      : `Suggest 4 more ${mode ? `${mode} options` : 'ways'} to travel from ${from} to ${to} for ${t.travellers} people, leaving around ${which === 'back' ? t.end_date : t.start_date}. ${mode ? `Only ${mode}s, on other operators or at other departure times than` : 'Cover other modes, and other departure times or operators, than'} these: ${known || 'none'}. Typical fares per person in rupees; an overnight journey that arrives on ${t.start_date} morning leaves the day before.`;
  const r = await askAI<{ options: Record<string, unknown>[] }>({
    task: 'chat',
    system:
      'You suggest realistic travel and stay options for an Indian trip-planning app. Use real operators, trains, airlines and stays only when you are confident they exist on that route or in that place today; otherwise describe the option. Never list airlines that have stopped flying (Go First, Jet Airways, Kingfisher), and never make up flight or train numbers: write "IndiGo evening flight" unless you are sure of the number. When the place has no airport or station, name the nearest one in the title and include the last leg (e.g. "IndiGo to Goa (Dabolim) + 2.5h cab"). Prices are typical estimates, never live fares.',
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
