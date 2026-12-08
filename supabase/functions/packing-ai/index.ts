// Suggests a packing list for a trip (place, month, activities, who's going) and adds it to the trip's list,
// skipping anything already on it.
import { admin, askAI, caller, cors, fail, json, logCall, underQuota } from './shared.ts';

const CATS = ['clothes', 'toiletries', 'documents', 'gadgets', 'health', 'other'];
const schema = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Short, like "Light rain jacket" or "Aadhaar or other photo ID"' },
          category: { type: 'string', enum: CATS },
          shared: { type: 'boolean', description: 'true when the group needs one between them (first-aid kit, speaker, power strip)' },
        },
        required: ['title', 'category', 'shared'],
      },
    },
  },
  required: ['items'],
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail('Use POST', 405);
  const who = await caller(req);
  if (!who) return fail('Please reload the app and try again.', 401);
  let tripId = '';
  try {
    tripId = String((await req.json()).trip_id ?? '');
  } catch {
    return fail('Bad request');
  }
  const { data: trip } = await who.db.from('trips').select('id,title,destination,start_date,end_date,travellers,plan,request').eq('id', tripId).maybeSingle();
  if (!trip) return fail("You're not part of this trip.", 403);
  if (!(await underQuota(who.user.id))) return fail("You've used today's AI limit for this test. Try again tomorrow.", 429);

  const a = admin();
  const { data: existing } = await a.from('packing_items').select('title').eq('trip_id', trip.id);
  const have = new Set((existing ?? []).map((x: { title: string }) => x.title.toLowerCase()));
  const things = (trip.plan?.days ?? []).flatMap((d: { items?: { title?: string }[] }) => (d.items ?? []).map((i) => i.title)).filter(Boolean).slice(0, 30);
  const travel = [...(trip.plan?.getting_there ?? []), ...(trip.plan?.getting_back ?? [])].filter((o: { best?: boolean }) => o.best).map((o: { mode?: string; title?: string }) => `${o.mode} ${o.title}`);
  const ask = `Trip: ${trip.destination}, ${trip.start_date} to ${trip.end_date}, ${trip.travellers} people (${trip.request?.who ?? 'group'}). Travel: ${travel.join('; ') || 'not chosen'}. Plan: ${things.join('; ')}.${have.size ? ` Already on the list: ${[...have].join(', ')}.` : ''}`;

  try {
    const r = await askAI<{ items: { title: string; category: string; shared: boolean }[] }>({
      task: 'chat',
      system:
        'You write packing lists for Indian travellers. Give 15–22 items that fit this place, season, activities and way of travel: clothes for the weather, documents (photo ID; tickets), toiletries, health (motion-sickness tablets for winding roads, any regular medicines), gadgets (power bank, chargers) and things for the activities (swimwear for beaches, trek shoes, warm layers for hills). Keep each title short. Mark items the group can share. Do not repeat items already on the list.',
      parts: [{ text: ask }],
      schema,
      maxTokens: 2500,
      temperature: 0.4,
      deadlineMs: 50_000,
    });
    await logCall(who.user.id, 'packing-ai', true, { model: r.model, ms: r.ms });
    const rows = (Array.isArray(r.data.items) ? r.data.items : [])
      .map((x) => ({ title: String(x.title ?? '').trim().slice(0, 80), category: CATS.includes(x.category) ? x.category : 'other', shared: !!x.shared }))
      .filter((x) => x.title && !have.has(x.title.toLowerCase()) && have.add(x.title.toLowerCase()))
      .slice(0, 25)
      .map((x) => ({ ...x, trip_id: trip.id, created_by: who.user.id }));
    if (rows.length) await a.from('packing_items').insert(rows);
    return json({ added: rows.length });
  } catch (e) {
    const msg = String((e as Error).message);
    await logCall(who.user.id, 'packing-ai', false, { error: msg });
    return fail(msg.startsWith('quota') ? 'The free AI is busy right now. Try again in a minute.' : "Couldn't suggest a list right now. Try again.", msg.startsWith('quota') ? 429 : 502);
  }
});
