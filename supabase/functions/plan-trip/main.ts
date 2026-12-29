// Builds a full trip plan with Gemini and saves it as a new trip owned by the caller, or puts it on a trip that is
// already there: for a new place, to fit everyone's private answers, or as the first plan of a trip friends were asked
// about before there was one.
import { fitPlan, limitsOf, quiet, type Row, RULE, told } from './limits.ts';
import { useRealTrains } from './rail.ts';
import { admin, askAI, caller, cors, fail, json, logCall, underQuota } from './shared.ts';

const THEMES = ['hills', 'beach', 'backwaters', 'desert', 'snow', 'heritage', 'city', 'plain'];
const MODES = ['bus', 'train', 'flight', 'drive', 'cab'];
const KINDS = ['bus', 'train', 'flight', 'cab', 'drive', 'stay', 'activity', 'insurance', 'other'];
const ITEM_KINDS = ['travel', 'stay', 'food', 'sight', 'activity', 'free'];

const travel = {
  type: 'object',
  properties: {
    mode: { type: 'string', enum: MODES },
    title: { type: 'string', description: 'The kind of ride, never a company, a train name or a number: "AC sleeper bus", "Non-AC seater bus", "Morning flight to Mangaluru, then a 3h cab", "Overnight train to Mysuru, then a 3h cab", "Your own car"' },
    depart: { type: 'string', description: 'When this kind usually leaves, like "10:30 PM"' },
    arrive: { type: 'string', description: 'When it usually arrives, like "4:30 AM"' },
    duration: { type: 'string', description: 'Door to door, like "6h 5m"' },
    price_per_person: { type: 'integer', description: 'What it usually costs one person in rupees, the last leg included' },
    price_low: { type: 'integer', description: 'The low end of the usual price for one person' },
    price_high: { type: 'integer', description: 'The high end of the usual price for one person' },
    depart_date: { type: 'string', description: 'YYYY-MM-DD the journey leaves: start_date for a weekend that leaves after work on Friday; otherwise an overnight bus that arrives on the first morning leaves the day before start_date.' },
    note: { type: 'string' },
    best: { type: 'boolean' },
  },
  required: ['mode', 'title', 'depart', 'arrive', 'duration', 'price_per_person', 'price_low', 'price_high', 'depart_date'],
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
    getting_there: { type: 'array', items: travel, minItems: 3 },
    getting_back: { type: 'array', items: travel, minItems: 3 },
    stays: {
      type: 'array',
      minItems: 3,
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'What kind of stay and where, never the name of a property: "Coffee-estate homestay near Madikeri"' },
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
    rail_from_code: { type: 'string', description: 'Indian Railways code of the main station for the start city (e.g. SBC for Bengaluru), or empty if no trains' },
    rail_to_code: { type: 'string', description: 'Indian Railways code of the station nearest the destination that trains reach (e.g. MAO for Goa), or empty' },
  },
  required: ['title', 'destination', 'theme', 'summary', 'start_date', 'end_date', 'nights', 'per_person', 'getting_there', 'getting_back', 'stays', 'days', 'checklist', 'tips', 'watch'],
};

const SYSTEM = `You plan trips for an Indian travel app used by friends, couples and families.
Write plain, friendly English for Indian travellers. Money is in Indian rupees, per person, as whole numbers.
Every price and time is an estimate of what is typical for that month; never claim live availability or exact fares.
Plan door to door from the start city. Offer 3 to 6 ways to get there and as many back, each a different kind of ride, so people can compare: an AC sleeper bus and a cheaper non-AC seater bus are two kinds, two bus companies are not; a morning flight and an evening flight are two kinds, two airlines are not. Cover every sensible mode: buses, a train when trains run, flying when it is sensible, and driving when it is under about 8 hours. Put the travellers' preferred modes first and mark the best one.
Never name a bus company, an airline, a train or their numbers anywhere in the plan: you can't see today's timetables, so say what kind of ride it is, when that kind usually leaves, how long it takes and the usual price range (price_low to price_high). The app adds real trains itself. When the place has no airport or railway station, name the nearest one in the title and include the last leg ("Morning flight to Goa, then a 2.5h cab"), with its time and cost in the duration and price. For a train, say in its note which class the price is for (Sleeper, 3AC or 2AC) and that seats sell out early on holidays. In the day plan too: "Catch the overnight bus", never a company's name.
Give 3 kinds of stay near the plan at different prices (simple, mid-range, a nicer one), each described and never named ("Beach-side homestay in Anjuna"), priced per room per night with the number of rooms needed for the group, and mark the best fit. People choose the real hotel in the app.
Make one day entry per calendar day from start_date to end_date. Each day has 3–6 items with clock times like "9:30 AM", realistic travel time between places, and meals.
When leave_after_work_friday is true, the trip is a normal Friday-to-Sunday weekend and people work that Friday: every way there leaves on the Friday evening (start_date) or overnight from it, so that Friday's day plan is only the evening departure, sightseeing starts on Saturday, and the way back leaves on the Sunday evening. Otherwise an overnight bus or train may leave the evening before start_date so the first day starts with the arrival, and the way back may leave on the last evening. Give every travel option its real depart_date.
When the trip includes the night of 31 December, everyone is at the destination by the afternoon of 31 December and that evening is planned around New Year's Eve (a countdown, a party or a special dinner that suits the group); no way there travels through that night. The same goes for any festival the request names: be there for it.
Respect food preferences (vegetarian means suggest vegetarian food) and pace (relaxed means fewer items and free time).
Keep the total per person close to the budget when one is given, and say in watch if it does not fit.
checklist lists only what should be booked ahead: getting there, the stay, getting back, and activities that need tickets or a jeep. Not meals or free sights.
watch has 1–3 practical cautions for that month (weather, roads, closures, crowds). tips has 2–4 short, specific tips.
Pick the theme that fits the place. If no destination is given, choose the best one for the request from the start city.
If the destination lists choices ("Ooty or Kodaikanal"), pick the one that fits the dates, budget and start city best and plan only that one; end the summary with a few words on why (e.g. "picked over Kodaikanal: easier to reach").
The details fields were checked by the person after they typed; where request_in_their_words disagrees with them, follow the fields. Use also_wanted for the feel of the trip.`;

/** Fixed-date national holidays and Good Friday: a Friday off, so an overnight journey can leave on Thursday. */
function holidayFriday(d: string): boolean {
  if (['01-01', '01-26', '05-01', '08-15', '10-02', '12-25'].includes(d.slice(5))) return true;
  const y = Number(d.slice(0, 4));
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, dd = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - dd - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  const easter = Date.UTC(y, month - 1, day);
  return new Date(easter - 2 * 86_400_000).toISOString().slice(0, 10) === d;
}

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
  /** Plan an existing trip again for a new destination and/or starting city (asked in Trip AI), or its first plan. */
  replan_trip_id?: string;
  /** Make it fit what everyone in the trip answered in private. Those answers are read here; the app never sends them. */
  fit?: boolean;
  /** The suggestion this replan answers, closed when done. */
  message_id?: string;
};

const int = (v: unknown, lo = 0, hi = 10_000_000) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
const str = (v: unknown, max = 200) => String(v ?? '').trim().slice(0, max);
const isoOk = (s: unknown) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

// deno-lint-ignore no-explicit-any
type Clean = Record<string, any>;

/** Bookings: always the way there, the stay and the way back (from the best options), then any tickets the AI listed. */
function bookingRows(clean: Clean) {
  // deno-lint-ignore no-explicit-any
  const best = (list: any[]) => list.find((o) => o.best) ?? list[0];
  const there = best(clean.getting_there);
  const back = best(clean.getting_back);
  const stay = best(clean.stays);
  const nice = (iso: string, time?: string) => {
    const d = new Date(`${iso}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return time || undefined;
    const s = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
    return time ? `${s}, ${time}` : s;
  };
  // deno-lint-ignore no-explicit-any
  const travelRow = (o: any, label: string, when?: string) => (o && o.mode !== 'drive' ? { kind: o.mode, title: `${label} · ${o.title || o.mode}`, when } : null);
  return [
    travelRow(there, 'Getting there', nice(there?.depart_date ?? clean.start_date, there?.depart)),
    stay ? { kind: 'stay', title: `Stay · ${stay.name || stay.kind || 'Stay'}`, when: `${nice(clean.start_date)} to ${nice(clean.end_date)}` } : null,
    travelRow(back, 'Getting back', nice(back?.depart_date ?? clean.end_date, back?.depart)),
    // deno-lint-ignore no-explicit-any
    ...clean.checklist.filter((c: any) => !['bus', 'train', 'flight', 'cab', 'drive', 'stay'].includes(c.kind)),
    // deno-lint-ignore no-explicit-any
  ].filter(Boolean) as any[];
}

/** "Madikeri, Coorg, Karnataka" → "Madikeri". */
const short = (place?: string | null) => String(place ?? '').split(',')[0].trim();
const parts = (place?: string | null) => String(place ?? '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean);
/** "Coorg, Karnataka" and "Madikeri, Coorg, Karnataka" are the same place to go; "Gokarna, Karnataka" isn't. */
const samePlace = (a?: string | null, b?: string | null) => {
  const [x, y] = [parts(a), parts(b)];
  return !!x.length && !!y.length && (x.includes(y[0]) || y.includes(x[0]));
};
const leg = (title: string) => title.split(' · ')[0];
const and = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : (xs[0] ?? ''));
/** A booking in a few words: "the bus there", "the stay", "Jeep to Mandalpatti". */
const say = (b: { kind: string; title: string }) => {
  const ride = ['bus', 'train', 'flight', 'cab'].includes(b.kind) ? b.kind : 'ride';
  return leg(b.title) === 'Getting there' ? `the ${ride} there` : leg(b.title) === 'Getting back' ? `the ${ride} back` : leg(b.title) === 'Stay' ? 'the stay' : b.title;
};

/**
 * Puts a new plan on an existing trip: the chat, people and expenses stay; bookings not yet booked are replaced
 * by the new plan's. Saved as one change with Undo.
 *
 * What was booked for the old place can't be used in the new one. It stays on the trip, marked as the old place's, so
 * its ticket is at hand for cancelling, and the new plan gets its own things to book. A new starting city only affects
 * the journeys, and going back to a place brings its bookings back.
 */
// deno-lint-ignore no-explicit-any
async function saveReplan(db: any, old: any, clean: Clean, startCity: string, request: Record<string, unknown>, travellers: number, userId: string, model: string, o: { messageId?: string; fits?: boolean | null } = {}) {
  const patch = {
    title: clean.title,
    destination: clean.destination,
    start_city: startCity,
    start_date: clean.start_date,
    end_date: clean.end_date,
    travellers,
    budget_per_person: old.budget_per_person,
    theme: clean.theme,
    request,
    plan: clean,
  };
  const { data: updated } = await db.from('trips').update(patch).eq('id', old.id).eq('updated_at', old.updated_at).select('id');
  if (!updated?.length) return fail('Someone changed the trip just now. Ask Trip AI again.', 409);
  // deno-lint-ignore no-explicit-any
  const all: any[] = (await db.from('bookings').select('*').eq('trip_id', old.id)).data ?? [];
  // The first plan of a trip that had none: nothing old to say goodbye to.
  const firstPlan = !old.plan;
  const was = old.destination || 'the old place';
  const now = clean.destination || 'the new place';
  const moved = !firstPlan && !samePlace(was, now);
  const newStart = !!old.start_city && !samePlace(old.start_city, startCity);
  const isLeg = (t: string) => ['Getting there', 'Getting back'].includes(leg(t));
  const label = moved ? `for ${short(was)}` : `from ${short(old.start_city)}`;
  const open = all.filter((b) => b.status !== 'booked' && !b.details?.old);
  const booked = all.filter((b) => b.status === 'booked');
  const stale = booked.filter((b) => moved || (newStart && isLeg(b.title)));
  const revived = all.filter((b) => b.details?.old && !b.details.old.cancelled && (moved ? samePlace(b.details.old.of, now) : newStart && isLeg(b.title) && samePlace(b.details.old.of, startCity)));
  const kept = [...booked.filter((b) => !stale.includes(b)), ...revived];
  const row = (b: Clean) => ({ id: b.id, kind: b.kind, title: b.title, status: b.status, status_source: b.status_source, details: b.details ?? {}, amount: b.amount, paid_by: b.paid_by });
  const changed = [
    ...stale.map((b) => ({ ...row(b), status: 'not_needed', details: { ...b.details, old: { label, of: moved ? was : old.start_city } } })),
    ...revived.map((b) => {
      const { old: _old, ...details } = b.details;
      return { ...row(b), status: 'booked', details };
    }),
  ];
  for (const b of changed) await db.from('bookings').update({ status: b.status, details: b.details }).eq('id', b.id);
  if (open.length) await db.from('bookings').delete().in('id', open.map((b) => b.id));
  const rows = bookingRows(clean).filter((r) => !kept.some((b) => ['Getting there', 'Stay', 'Getting back'].includes(leg(b.title)) && leg(b.title) === leg(r.title)));
  const { data: added } = rows.length
    ? await db
        .from('bookings')
        .insert(rows.map((c, i) => ({ trip_id: old.id, kind: c.kind, title: c.title, sort: i + 1, details: { when: c.when, note: c.note } })))
        .select('id')
    : { data: [] };
  const made = o.fits != null && !moved && !newStart;
  const changes = [
    ...(firstPlan ? [`Place: ${now}`] : moved ? [`Place: ${was} → ${now}`] : newStart ? [`Starting from ${startCity}`] : []),
    `New day plan, ways to travel and stays`,
    ...(o.fits ? ['Fits everyone who has answered'] : []),
    ...(stale.length ? [`Booked ${label}: ${and(stale.map(say))}. Cancel what you don't need.`.slice(0, 200)] : []),
    ...(kept.length ? [`Still booked: ${and(kept.map(say))}`.slice(0, 200)] : []),
  ];
  const summary = firstPlan ? `A plan for ${now}` : made ? (o.fits ? 'Made it fit everyone' : 'A new plan, as close as it gets') : moved ? `New plan for ${now}` : `New plan from ${startCity}`;
  const { data: op } = await db
    .from('trip_ops')
    .insert({
      trip_id: old.id,
      actor_id: userId,
      summary,
      changes,
      ops: [{ op: 'change_place', destination: clean.destination, start_city: startCity }],
      before: {
        trip: { title: old.title, destination: old.destination, start_city: old.start_city, start_date: old.start_date, end_date: old.end_date, travellers: old.travellers, budget_per_person: old.budget_per_person, theme: old.theme, request: old.request ?? {}, plan: old.plan },
        bookings: changed.map((c) => row(all.find((b) => b.id === c.id))),
        removed_bookings: open,
      },
      after: { trip: patch, bookings: changed, added_bookings: (added ?? []).map((b: { id: string }) => b.id), added_expenses: [] },
    })
    .select('id')
    .single();
  const payload = { v: 2, summary, changes, op_id: op?.id, status: 'applied', requested_by: userId };
  let cardId: string | undefined;
  if (o.messageId) {
    // The planner applied a member's suggestion: that card becomes the change.
    const { data: m } = await db.from('messages').select('id,payload,user_id').eq('id', o.messageId).eq('trip_id', old.id).eq('kind', 'proposal').maybeSingle();
    if (m) {
      await db.from('messages').update({ kind: 'action', body: summary, payload: { ...m.payload, ...payload, requested_by: m.payload?.requested_by ?? m.user_id, applied_by: userId } }).eq('id', m.id);
      cardId = m.id;
    }
  }
  if (!cardId) {
    const { data: card } = await db.from('messages').insert({ trip_id: old.id, user_id: userId, kind: 'action', body: summary, payload }).select('id').single();
    cardId = card?.id;
  }
  if (op?.id && cardId) await db.from('trip_ops').update({ message_id: cardId }).eq('id', op.id);
  await db.from('messages').insert({
    trip_id: old.id,
    user_id: null,
    kind: 'ai',
    body: `Your ${firstPlan ? '' : 'new '}plan for ${now} is ready: ${clean.nights} night${clean.nights === 1 ? '' : 's'}, about ₹${Number(clean.per_person?.total ?? 0).toLocaleString('en-IN')} each.${o.fits ? ' It fits everyone who has answered.' : o.fits === false ? " It's the closest I could get to what everyone answered; more days or a nearer place would help." : ''}${stale.length ? ` What you'd booked ${label} is at the end of Book, so you can cancel it.` : ''} Ask me for any changes.`,
    payload: { basis: 'plan', model },
  });
  return json({ trip_id: old.id, op_id: op?.id, ...(o.fits != null ? { fits: o.fits } : {}) });
}

export async function handle(req: Request): Promise<Response> {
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
  const today = new Date().toISOString().slice(0, 10);
  if (!(await underQuota(user.id))) return fail("You've used today's AI limit for this test. Try again tomorrow.", 429);

  // Planning again: the trip's own dates, people, budget and preferences, with the new place.
  // deno-lint-ignore no-explicit-any
  let old: any = null;
  if (r.replan_trip_id) {
    const a = admin();
    const { data: t } = await a.from('trips').select('id,title,destination,start_city,start_date,end_date,travellers,budget_per_person,theme,request,plan,updated_at').eq('id', str(r.replan_trip_id, 40)).maybeSingle();
    const { data: me } = t ? await a.from('trip_members').select('role').eq('trip_id', t.id).eq('user_id', user.id).maybeSingle() : { data: null };
    if (!t || !me) return fail("You're not part of this trip.", 403);
    if (me.role !== 'owner' && me.role !== 'planner') return fail('A planner can plan the trip again.', 403);
    old = t;
    const prev = (t.request ?? {}) as Req;
    const destination = str(r.destination, 80) || t.destination;
    const startCity = str(r.start_city, 60) || t.start_city;
    // Their first words named the old place, so they're left out once the place changes.
    const samePlace = destination.toLowerCase() === String(t.destination ?? '').toLowerCase();
    const nights = t.start_date && t.end_date ? Math.round((Date.parse(t.end_date) - Date.parse(t.start_date)) / 86_400_000) : 2;
    r = {
      ...prev,
      text: samePlace ? prev.text : undefined,
      destination,
      start_city: startCity,
      // A trip without dates yet takes the ones that were picked for it.
      start_date: t.start_date ?? (isoOk(r.start_date) ? r.start_date : undefined) ?? prev.start_date,
      end_date: t.end_date ?? (isoOk(r.end_date) ? r.end_date : undefined) ?? prev.end_date,
      length: nights <= 2 ? 'weekend' : nights <= 5 ? 'short' : 'week',
      travellers: (r.fit && r.travellers ? int(r.travellers, 1, 30) : null) ?? t.travellers ?? prev.travellers,
      who: prev.who ?? (t.travellers > 1 ? 'friends' : undefined),
      budget_per_person: t.budget_per_person ?? prev.budget_per_person,
      wishes: str(r.wishes, 200) || prev.wishes,
      replan_trip_id: t.id,
      message_id: r.message_id,
      fit: r.fit,
    };
  }
  const travellers = int(r.travellers ?? 2, 1, 30);
  // What people answered in private. Read here and told to the model with a rule to keep quiet about it.
  let limits: ReturnType<typeof limitsOf> | null = null;
  if (old && r.fit) {
    const a = admin();
    const [{ data: rows }, { data: no }, { data: all }] = await Promise.all([
      a.from('trip_answers').select('user_id,max_budget,no_limit,wont,note').eq('trip_id', old.id),
      a.from('trip_yes').select('user_id').eq('trip_id', old.id).eq('yes', false),
      a.from('trip_members').select('user_id').eq('trip_id', old.id),
    ]);
    const out = (no ?? []).map((x: { user_id: string }) => x.user_id);
    const going = (all ?? []).map((x: { user_id: string }) => x.user_id).filter((x) => !out.includes(x));
    const done = ((rows ?? []) as Row[]).filter((x) => going.includes(x.user_id) && (x.no_limit || x.max_budget != null)).length;
    // With one or two answers in a bigger group, the new plan would point at whoever answered (the same rule as in fit).
    const need = Math.max(old.travellers ?? 0, going.length) <= 2 ? 2 : 3;
    if (done < need) return fail(need === 2 ? 'Wait until both of you have answered.' : 'Wait until three of you have answered. Then nobody can tell whose answer changed the plan.', 409);
    limits = limitsOf((rows ?? []) as Row[], out);
  }

  // A plain Friday-to-Sunday weekend (not a holiday Friday): people work on Friday, so they leave that evening.
  const sd = isoOk(r.start_date) ? (r.start_date as string) : '';
  const ed = isoOk(r.end_date) ? (r.end_date as string) : '';
  const workFriday = !!sd && !!ed && new Date(`${sd}T00:00:00Z`).getUTCDay() === 5 && Math.round((Date.parse(ed) - Date.parse(sd)) / 86_400_000) === 2 && !holidayFriday(sd);
  const ask = {
    today,
    leave_after_work_friday: workFriday || undefined,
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
    private_limits: limits ? told(limits) : undefined,
  };

  let plan: Record<string, any>;
  let model = '';
  try {
    const out = await askAI<Record<string, any>>({
      task: 'plan',
      system: ask.private_limits ? `${SYSTEM}\n${RULE}` : SYSTEM,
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
  // The usual price from low to high, when the two make sense with the price in between.
  const range = (o: any) => {
    const [lo, hi, at] = [int(o?.price_low, 0, 500000), int(o?.price_high, 0, 500000), int(o?.price_per_person, 0, 500000)];
    return lo > 0 && hi >= lo && hi <= lo * 3 && at >= lo * 0.8 && at <= hi * 1.2 ? { price_low: lo, price_high: hi } : {};
  };
  const opt = (o: any) => ({
    mode: MODES.includes(o?.mode) ? o.mode : 'bus',
    title: str(o?.title, 100),
    depart: str(o?.depart, 30),
    arrive: str(o?.arrive, 30),
    duration: str(o?.duration, 30),
    price_per_person: int(o?.price_per_person, 0, 500000),
    ...range(o),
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

  // Real trains, names, times and fares in place of the AI's, when the RailCore key is set up.
  try {
    const swapped = await useRealTrains(clean, ask.start_city, { from: str(plan.rail_from_code, 6), to: str(plan.rail_to_code, 6) });
    if (swapped) console.log(`plan-trip: ${swapped} real trains`);
  } catch (e) {
    console.error(`plan-trip rail: ${String(e).slice(0, 200)}`);
  }

  // ---- fit what everyone answered in private, and keep quiet about it ----
  let fits: boolean | null = null;
  if (limits && ask.private_limits) {
    fits = fitPlan(clean, limits, travellers);
    quiet(clean);
  }

  // ---- save ----
  const db = admin();
  const request = { ...r, travellers, replan_trip_id: undefined, message_id: undefined, fit: undefined };
  if (old) return await saveReplan(db, old, clean, ask.start_city, request, travellers, user.id, model, { messageId: r.message_id, fits });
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
      request,
      plan: clean,
    })
    .select('id')
    .single();
  if (error || !trip) return fail("Couldn't save the trip. Try again.", 500);

  const rows = bookingRows(clean);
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
}
