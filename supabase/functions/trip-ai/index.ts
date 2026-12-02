// Answers questions in a trip's chat and, when asked for a change, posts a before/after proposal.
import { admin, caller, cors, fail, geminiJSON, json, logCall, underQuota } from './shared.ts';

const ITEM_KINDS = ['travel', 'stay', 'food', 'sight', 'activity', 'free'];

const schema = {
  type: 'object',
  properties: {
    answer: { type: 'string', description: 'Plain text, 2–6 short sentences. Bullet lines may start with "• ".' },
    basis: { type: 'string', enum: ['plan', 'general', 'mixed'] },
    proposal: {
      type: 'object',
      description: 'Only when the person asks to change the plan',
      properties: {
        summary: { type: 'string', description: 'Like "Swap Abbey Falls for a slow morning"' },
        day_index: { type: 'integer', description: '0-based index into plan.days' },
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              time: { type: 'string' },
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
      required: ['summary', 'day_index', 'items'],
    },
  },
  required: ['answer', 'basis'],
};

const SYSTEM = `You are Trip AI inside a group trip-planning app in India. People ask about their trip's places, stays, food, travel and timings, or ask to change the plan.
Answer briefly and concretely in plain text (no headings or markdown tables). Use the trip plan first.
For general facts (opening hours, entry fees, typical weather, distances) use your knowledge, say they are typical, and suggest checking before going.
Never invent live prices, seat availability or booking confirmations. Money is in Indian rupees.
If the person asks to add, remove, move or swap something, include a proposal for exactly one day: its day_index, a short summary, and the complete new list of items for that day (keep the items that don't change, keep times realistic). Say in the answer that you've posted the change for a planner to approve.
If nothing should change, leave proposal out. Set basis to "plan", "general" or "mixed" depending on where the answer comes from.`;

const str = (v: unknown, max = 200) => String(v ?? '').trim().slice(0, max);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail('Use POST', 405);
  const who = await caller(req);
  if (!who) return fail('Please reload the app and try again.', 401);
  const { user, db } = who;

  let body: { trip_id?: string; text?: string; private?: boolean };
  try {
    body = await req.json();
  } catch {
    return fail('Bad request');
  }
  const text = str(body.text, 1200);
  if (!body.trip_id || !text) return fail('Ask a question first.');

  // Row-level security makes sure the caller is in this trip.
  const { data: trip } = await db.from('trips').select('id,title,destination,start_city,start_date,end_date,travellers,request,plan').eq('id', body.trip_id).maybeSingle();
  if (!trip) return fail("You're not part of this trip.", 403);
  if (!(await underQuota(user.id))) return fail("You've used today's AI limit for this test. Try again tomorrow.", 429);

  const a = admin();
  const [{ data: members }, { data: bookings }, { data: recent }] = await Promise.all([
    a.from('trip_members').select('user_id,role').eq('trip_id', trip.id),
    a.from('bookings').select('kind,title,status').eq('trip_id', trip.id).order('sort'),
    a.from('messages').select('user_id,kind,body,visible_to,created_at').eq('trip_id', trip.id).order('created_at', { ascending: false }).limit(14),
  ]);
  const ids = (members ?? []).map((m) => m.user_id);
  const { data: profiles } = ids.length ? await a.from('profiles').select('id,name').in('id', ids) : { data: [] };
  const nameOf = new Map((profiles ?? []).map((p: { id: string; name: string | null }) => [p.id, p.name || 'Guest']));
  const chat = (recent ?? [])
    .filter((m) => !m.visible_to || m.visible_to === user.id)
    .reverse()
    .map((m) => `${m.kind === 'ai' ? 'Trip AI' : m.kind === 'system' ? 'System' : nameOf.get(m.user_id) ?? 'Someone'}: ${str(m.body, 300)}`);

  const plan = (trip.plan ?? {}) as Record<string, any>;
  const context = {
    trip: { title: trip.title, destination: trip.destination, from: trip.start_city, dates: [trip.start_date, trip.end_date], travellers: trip.travellers, preferences: trip.request },
    people: (members ?? []).map((m) => ({ name: nameOf.get(m.user_id), role: m.role })),
    asked_by: nameOf.get(user.id) ?? 'Guest',
    bookings: bookings ?? [],
    plan: { summary: plan.summary, per_person: plan.per_person, getting_there: plan.getting_there, getting_back: plan.getting_back, stays: plan.stays, days: plan.days, watch: plan.watch },
    recent_chat: chat,
  };

  let out: { answer: string; basis: string; proposal?: { summary: string; day_index: number; items: any[] } };
  let model = '';
  try {
    const r = await geminiJSON<typeof out>({
      system: SYSTEM,
      parts: [{ text: `Trip context (JSON):\n${JSON.stringify(context)}\n\nQuestion from ${context.asked_by}: ${text}` }],
      schema,
      tier: 'lite',
      maxTokens: 4000,
      temperature: 0.4,
      // Chat answers take seconds; a model that hasn't answered in 30 s is stuck, so move on and leave time to retry.
      attemptMs: 30_000,
    });
    out = r.data;
    model = r.model;
    await logCall(user.id, 'trip-ai', true);
  } catch (e) {
    await logCall(user.id, 'trip-ai', false);
    const msg = String((e as Error).message);
    console.error(`trip-ai failed: ${msg}`);
    return fail(msg.startsWith('quota') ? 'The free AI is busy right now. Try again in a few minutes.' : "Trip AI couldn't answer that. Try asking another way.", msg.startsWith('quota') ? 429 : 502);
  }

  const answer = str(out.answer, 3000) || "I'm not sure about that one.";
  await a.from('messages').insert({
    trip_id: trip.id,
    user_id: null,
    kind: 'ai',
    body: answer,
    payload: { basis: ['plan', 'general', 'mixed'].includes(out.basis) ? out.basis : 'general', asked: text.slice(0, 200), model },
    visible_to: body.private ? user.id : null,
  });

  const p = out.proposal;
  const days = Array.isArray(plan.days) ? plan.days : [];
  if (p && Number.isInteger(p.day_index) && days[p.day_index] && Array.isArray(p.items) && p.items.length) {
    const items = p.items.slice(0, 10).map((it: any) => ({
      time: str(it?.time, 20),
      title: str(it?.title, 120),
      kind: ITEM_KINDS.includes(it?.kind) ? it.kind : 'sight',
      place: str(it?.place, 120) || undefined,
      duration: str(it?.duration, 30) || undefined,
      cost_per_person: it?.cost_per_person ? Math.max(0, Math.round(Number(it.cost_per_person))) : undefined,
      note: str(it?.note, 240) || undefined,
    }));
    const line = (it: { time?: string; title?: string }) => `${it.time ?? ''} ${it.title ?? ''}`.trim();
    await a.from('messages').insert({
      trip_id: trip.id,
      user_id: null,
      kind: 'proposal',
      body: str(p.summary, 160),
      payload: {
        summary: str(p.summary, 160) || 'Suggested change',
        day_index: p.day_index,
        before: (days[p.day_index].items ?? []).map(line).slice(0, 10),
        after: items.map(line),
        items,
        status: 'pending',
        requested_by: user.id,
      },
    });
  }
  return json({ ok: true });
});
