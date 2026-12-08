// Builds a full trip plan with Gemini and saves it as a new trip owned by the caller.
import { admin, askAI, caller, cors, fail, json, logCall, underQuota } from './shared.ts';

const THEMES = ['hills', 'beach', 'backwaters', 'desert', 'snow', 'heritage', 'city', 'plain'];
const MODES = ['bus', 'train', 'flight', 'drive', 'cab'];
const KINDS = ['bus', 'train', 'flight', 'cab', 'drive', 'stay', 'activity', 'insurance', 'other'];
const ITEM_KINDS = ['travel', 'stay', 'food', 'sight', 'activity', 'free'];

const travel = {
  type: 'object',
  properties: {
    mode: { type: 'string', enum: MODES },
    title: { type: 'string', description: 'Operator and type, e.g. "KSRTC Airavat sleeper" or "Shatabdi Express"' },
    depart: { type: 'string', description: 'Typical departure time like "10:45 PM"' },
    arrive: { type: 'string', description: 'Typical arrival time like "4:50 AM"' },
    duration: { type: 'string', description: 'Like "6h 5m"' },
    price_per_person: { type: 'integer', description: 'Typical fare in rupees per person' },
    depart_date: { type: 'string', description: 'YYYY-MM-DD the journey leaves. An overnight bus that arrives on the first morning leaves the day before start_date.' },
    note: { type: 'string' },
    best: { type: 'boolean' },
  },
  required: ['mode', 'title', 'depart', 'arrive', 'duration', 'price_per_person', 'depart_date'],
};

const schema = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Short, like "Coorg weekend" or "Kerala in 5 days"' },
    destination: { type: 'string', description: 'Main town and state, like "Madikeri, Coorg, Karnataka"' },
    theme: { type: 'string', enum: THEMES },
    summary: { type: 'string', description: 'One friendly line about the trip' },
    start_date: { type: 'string', description: 'YYYY-MM-DD' },
    end_date: { type: 'string', description: 'YYYY-MM-DD' },
    nights: { type: 'integer' },
    per_person: {
      type: 'object',
      properties: { total: { type: 'integer' }, travel: { type: 'integer' }, stay: { type: 'integer' }, food: { type: 'integer' }, local: { type: 'integer' } },
      required: ['total', 'travel', 'stay', 'food', 'local'],
    },
    getting_there: { type: 'array', items: travel, minItems: 4 },
    getting_back: { type: 'array', items: travel, minItems: 4 },
    stays: {
      type: 'array',
      minItems: 4,
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'A real, well-known stay if you are confident, otherwise a description like "Coffee-estate homestay near Madikeri"' },
          kind: { type: 'string', description: 'Homestay, hotel, resort, hostel…' },
          area: { type: 'string' },
          price_per_night: { type: 'integer', description: 'Per room per night in rupees' },
          rooms: { type: 'integer' },
          note: { type: 'string' },
          best: { type: 'boolean' },
        },
        required: ['name', 'kind', 'area', 'price_per_night', 'rooms'],
      },
    },
    days: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          date: { type: 'string', description: 'YYYY-MM-DD' },
          label: { type: 'string', description: 'Like "Arrive and settle in"' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                time: { type: 'string', description: 'Like "9:30 AM"' },
                title: { type: 'string' },
                kind: { type: 'string', enum: ITEM_KINDS },
                place: { type: 'string' },
                duration: { type: 'string' },
                cost_per_person: { type: 'integer' },
                note: { type: 'string' },
              },
              required: ['time', 'title', 'kind'],
            },
          },
        },
        required: ['date', 'label', 'items'],
      },
    },
    checklist: {
      type: 'array',
      description: 'Only things that need booking ahead',
      items: {
        type: 'object',
        properties: { kind: { type: 'string', enum: KINDS }, title: { type: 'string' }, when: { type: 'string' }, note: { type: 'string' } },
        required: ['kind', 'title'],
      },
    },
    tips: { type: 'array', items: { type: 'string' } },
    watch: { type: 'array', items: { type: 'string' } },
  },
  required: ['title', 'destination', 'theme', 'summary', 'start_date', 'end_date', 'nights', 'per_person', 'getting_there', 'getting_back', 'stays', 'days', 'checklist', 'tips', 'watch'],
};

const SYSTEM = `You plan trips for an Indian travel app used by friends, couples and families.
Write plain, friendly English for Indian travellers. Money is in Indian rupees, per person, as whole numbers.
Every price and time is an estimate of what is typical for that month; never claim live availability or exact fares.
Plan door to door from the start city. Offer 6–8 realistic ways to get there and 6–8 ways back so people can compare. Cover every sensible mode, and give at least 2 options for each mode that makes sense on the route: 2–3 flights on different airlines or at different times when flying is sensible, 2 trains when trains run, 2–3 buses (e.g. an AC sleeper and a cheaper seater), and driving when it is under about 8 hours. Put the travellers' preferred modes first and mark the best one. Give fewer only when no other real option exists.
Use real operators, trains or airlines only when they run that route today; never list airlines that have stopped flying (Go First, Jet Airways, Kingfisher). Don't make up flight or train numbers: write "IndiGo morning flight" unless you are sure of the number. When the place has no airport or railway station, name the nearest one in the title and include the last leg (e.g. "IndiGo to Goa (Dabolim) + 2.5h cab"), with its time and cost in the duration and price. Otherwise describe the option ("Overnight sleeper bus").
Give 5 stay options near the plan across price levels (budget, mid-range, a nicer pick) and types (hotel, homestay, resort or hostel as fits), priced per room per night with the number of rooms needed for the group, and mark the best fit.
Make one day entry per calendar day from start_date to end_date. Each day has 3–6 items with clock times like "9:30 AM", realistic travel time between places, and meals.
An overnight bus or train may leave the evening before start_date so the first day starts with the arrival, and the way back may leave on the last evening; give every travel option its real depart_date.
Respect food preferences (vegetarian means suggest vegetarian food) and pace (relaxed means fewer items and free time).
Keep the total per person close to the budget when one is given, and say in watch if it does not fit.
checklist lists only what should be booked ahead: getting there, the stay, getting back, and activities that need tickets or a jeep. Not meals or free sights.
watch has 1–3 practical cautions for that month (weather, roads, closures, crowds). tips has 2–4 short, specific tips.
Pick the theme that fits the place. If no destination is given, choose the best one for the request from the start city.
If the destination lists choices ("Ooty or Kodaikanal"), pick the one that fits the dates, budget and start city best and plan only that one; end the summary with a few words on why (e.g. "picked over Kodaikanal: easier to reach").
The details fields were checked by the person after they typed; where request_in_their_words disagrees with them, follow the fields. Use also_wanted for the feel of the trip.`;

type Req = {
  text?: string;
  destination?: string;
  start_city?: string;
  length?: string;
  start_date?: string;
  end_date?: string;
  travellers?: number;
  who?: string;
  budget_per_person?: number;
  food?: string;
  pace?: string;
  modes?: string[];
  wishes?: string;
};

const int = (v: unknown, lo = 0, hi = 10_000_000) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
const str = (v: unknown, max = 200) => String(v ?? '').trim().slice(0, max);
const isoOk = (s: unknown) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail('Use POST', 405);
  const who = await caller(req);
  if (!who) return fail('Please reload the app and try again.', 401);
  const { user } = who;

  let r: Req;
  try {
    r = await req.json();
  } catch {
    return fail('Bad request');
  }
  const travellers = int(r.travellers ?? 2, 1, 30);
  const today = new Date().toISOString().slice(0, 10);
  if (!(await underQuota(user.id))) return fail("You've used today's AI limit for this test. Try again tomorrow.", 429);

  const ask = {
    today,
    request_in_their_words: str(r.text, 600) || undefined,
    also_wanted: str(r.wishes, 200) || undefined,
    destination: str(r.destination, 80) || undefined,
    start_city: str(r.start_city, 60) || 'Bengaluru',
    start_date: isoOk(r.start_date) ? r.start_date : undefined,
    end_date: isoOk(r.end_date) ? r.end_date : undefined,
    trip_length: r.length,
    travellers,
    group: r.who,
    budget_per_person_rupees: r.budget_per_person ? int(r.budget_per_person, 500, 1_000_000) : 'not given',
    food: r.food === 'veg' ? 'vegetarian' : 'any',
    pace: r.pace === 'packed' ? 'packed' : 'relaxed',
    preferred_modes: Array.isArray(r.modes) && r.modes.length ? r.modes.filter((m) => MODES.includes(m)) : 'any',
  };

  let plan: Record<string, any>;
  let model = '';
  try {
    const out = await askAI<Record<string, any>>({
      task: 'plan',
      system: SYSTEM,
      parts: [{ text: `Plan this trip. Details as JSON:\n${JSON.stringify(ask, null, 1)}` }],
      schema,
      maxTokens: 20000,
      temperature: 0.5,
    });
    plan = out.data;
    model = out.model;
    await logCall(user.id, 'plan-trip', true, { model: out.model, ms: out.ms });
  } catch (e) {
    const msg = String((e as Error).message);
    await logCall(user.id, 'plan-trip', false, { error: msg });
    console.error(`plan-trip failed: ${msg}`);
    return fail(msg.startsWith('quota') ? "The free AI is busy right now. Try again in a few minutes." : "The AI couldn't plan this one. Try again, or add a bit more detail.", msg.startsWith('quota') ? 429 : 502);
  }

  // ---- tidy what came back ----
  const days = (Array.isArray(plan.days) ? plan.days : []).slice(0, 20).map((d: any) => ({
    date: isoOk(d?.date) ? d.date : '',
    label: str(d?.label, 80),
    items: (Array.isArray(d?.items) ? d.items : []).slice(0, 10).map((it: any) => ({
      time: str(it?.time, 20),
      title: str(it?.title, 120),
      kind: ITEM_KINDS.includes(it?.kind) ? it.kind : 'sight',
      place: str(it?.place, 120) || undefined,
      duration: str(it?.duration, 30) || undefined,
      cost_per_person: it?.cost_per_person ? int(it.cost_per_person, 0, 200000) : undefined,
      note: str(it?.note, 240) || undefined,
    })),
  }));
  const startDate = ask.start_date ?? (isoOk(plan.start_date) ? plan.start_date : days[0]?.date || today);
  const endDate = ask.end_date ?? (isoOk(plan.end_date) ? plan.end_date : days[days.length - 1]?.date || startDate);
  const opt = (o: any) => ({
    mode: MODES.includes(o?.mode) ? o.mode : 'bus',
    title: str(o?.title, 100),
    depart: str(o?.depart, 30),
    arrive: str(o?.arrive, 30),
    duration: str(o?.duration, 30),
    price_per_person: int(o?.price_per_person, 0, 500000),
    depart_date: isoOk(o?.depart_date) ? (o.depart_date as string) : undefined,
    note: str(o?.note, 200) || undefined,
    best: !!o?.best,
  });
  const pp = plan.per_person ?? {};
  const clean = {
    title: str(plan.title, 80) || `${str(plan.destination, 40)} trip`,
    destination: str(plan.destination, 100),
    theme: THEMES.includes(plan.theme) ? plan.theme : 'plain',
    summary: str(plan.summary, 300),
    start_date: startDate,
    end_date: endDate,
    nights: int(plan.nights, 0, 60),
    per_person: { total: int(pp.total), travel: int(pp.travel), stay: int(pp.stay), food: int(pp.food), local: int(pp.local) },
    getting_there: (Array.isArray(plan.getting_there) ? plan.getting_there : []).slice(0, 10).map(opt),
    getting_back: (Array.isArray(plan.getting_back) ? plan.getting_back : []).slice(0, 10).map(opt),
    stays: (Array.isArray(plan.stays) ? plan.stays : []).slice(0, 6).map((s: any) => ({
      name: str(s?.name, 100),
      kind: str(s?.kind, 40),
      area: str(s?.area, 80),
      price_per_night: int(s?.price_per_night, 0, 500000),
      rooms: int(s?.rooms, 1, 20) || 1,
      note: str(s?.note, 200) || undefined,
      best: !!s?.best,
    })),
    days,
    checklist: (Array.isArray(plan.checklist) ? plan.checklist : []).slice(0, 12).map((c: any) => ({
      kind: KINDS.includes(c?.kind) ? c.kind : 'other',
      title: str(c?.title, 140),
      when: str(c?.when, 60) || undefined,
      note: str(c?.note, 200) || undefined,
    })),
    tips: (Array.isArray(plan.tips) ? plan.tips : []).slice(0, 5).map((t: unknown) => str(t, 220)).filter(Boolean),
    watch: (Array.isArray(plan.watch) ? plan.watch : []).slice(0, 4).map((t: unknown) => str(t, 220)).filter(Boolean),
  };
  if (!clean.per_person.total) clean.per_person.total = clean.per_person.travel + clean.per_person.stay + clean.per_person.food + clean.per_person.local;

  // The day each way there or back really leaves, read from the day plan when it shows the departure or the
  // arrival (an overnight bus whose arrival opens the first day left the evening before); otherwise the AI's
  // depart_date when it is within two days of the trip.
  const clock = (t?: string) => {
    const m = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i.exec(t ?? '');
    if (!m) return null;
    return (Number(m[1]) % 12) * 60 + (m[3].toLowerCase() === 'pm' ? 720 : 0) + Number(m[2] ?? 0);
  };
  const shiftDay = (iso: string, n: number) => {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const gap = (a: string, b: string) => Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000;
  const travelItem = (i: any) => i.kind === 'travel' || /arriv|reach|land|depart|leave|board/i.test(i.title ?? '');
  const departDay = (base: string, back: boolean, o: ReturnType<typeof opt>) => {
    const ai = o.depart_date && gap(o.depart_date, base) <= 2 ? o.depart_date : null;
    const dep = clock(o.depart);
    const arr = clock(o.arrive);
    if (dep == null || arr == null || arr >= dep) return ai ?? base; // arrives the same day
    const d = days.find((x: any) => x.date === base) ?? (back ? days[days.length - 1] : days[0]);
    const near = (t: number, within: number, morning: boolean) =>
      (d?.items ?? []).some((i: any) => {
        const x = clock(i.time);
        return x != null && travelItem(i) && Math.abs(x - t) <= within && (!morning || x < 720);
      });
    // What the day plan shows wins over what the AI said.
    if (near(dep, 60, false)) return base;
    if (near(arr, 90, true)) return shiftDay(base, -1);
    return ai ?? base;
  };
  for (const o of clean.getting_there) o.depart_date = departDay(clean.start_date, false, o);
  for (const o of clean.getting_back) o.depart_date = departDay(clean.end_date, true, o);

  // ---- save ----
  const db = admin();
  const { data: trip, error } = await db
    .from('trips')
    .insert({
      owner_id: user.id,
      title: clean.title,
      destination: clean.destination,
      start_city: ask.start_city,
      start_date: clean.start_date,
      end_date: clean.end_date,
      travellers,
      budget_per_person: r.budget_per_person ? int(r.budget_per_person) : null,
      theme: clean.theme,
      request: { ...r, travellers },
      plan: clean,
    })
    .select('id')
    .single();
  if (error || !trip) return fail("Couldn't save the trip. Try again.", 500);

  // Bookings: always the way there, the stay and the way back (from the best options), then any tickets the AI listed.
  const best = <T extends { best: boolean }>(list: T[]) => list.find((o) => o.best) ?? list[0];
  const there = best(clean.getting_there);
  const back = best(clean.getting_back);
  const stay = best(clean.stays);
  const nice = (iso: string, time?: string) => {
    const d = new Date(`${iso}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return time || undefined;
    const s = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
    return time ? `${s}, ${time}` : s;
  };
  const travelRow = (o: ReturnType<typeof opt> | undefined, label: string, when?: string) =>
    o && o.mode !== 'drive' ? { kind: o.mode, title: `${label} · ${o.title || o.mode}`, when } : null;
  const rows = [
    travelRow(there, 'Getting there', nice(there?.depart_date ?? clean.start_date, there?.depart)),
    stay ? { kind: 'stay', title: `Stay · ${stay.name || stay.kind || 'Stay'}`, when: `${nice(clean.start_date)} to ${nice(clean.end_date)}` } : null,
    travelRow(back, 'Getting back', nice(back?.depart_date ?? clean.end_date, back?.depart)),
    ...clean.checklist.filter((c) => !['bus', 'train', 'flight', 'cab', 'drive', 'stay'].includes(c.kind)),
  ].filter(Boolean);
  if (rows.length) {
    await db.from('bookings').insert(
      rows.map((c: any, i: number) => ({ trip_id: trip.id, kind: c.kind, title: c.title, sort: i + 1, details: { when: c.when, note: c.note } })),
    );
  }
  await db.from('messages').insert({
    trip_id: trip.id,
    user_id: null,
    kind: 'ai',
    body: `Your plan is ready. Ask me anything about ${clean.destination || 'the trip'}: places, stays, travel, or a change to the plan.`,
    payload: { basis: 'plan', model },
  });

  return json({ trip_id: trip.id });
});
