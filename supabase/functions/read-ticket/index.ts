// Reads a ticket photo or screenshot and returns the booking details. The image is not stored.
import { caller, cors, fail, geminiJSON, json, logCall, underQuota } from './shared.ts';

const KINDS = ['bus', 'train', 'flight', 'cab', 'drive', 'stay', 'activity', 'insurance', 'other'];

const schema = {
  type: 'object',
  properties: {
    readable: { type: 'boolean', description: 'false if this is not a ticket or booking confirmation' },
    kind: { type: 'string', enum: KINDS },
    operator: { type: 'string', description: 'Bus operator, train name and number, airline and flight, or hotel name' },
    from: { type: 'string' },
    to: { type: 'string' },
    date: { type: 'string', description: 'Travel or check-in date as printed, like "Fri, 11 Dec 2026"' },
    depart: { type: 'string', description: 'Departure or check-in time' },
    arrive: { type: 'string', description: 'Arrival or check-out time' },
    seats: { type: 'string', description: 'Seat numbers, berth, or room type' },
    pnr: { type: 'string', description: 'PNR, booking ID or confirmation number' },
    amount: { type: 'number', description: 'Total amount paid in rupees' },
    passengers: { type: 'integer' },
  },
  required: ['readable'],
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail('Use POST', 405);
  const who = await caller(req);
  if (!who) return fail('Please reload the app and try again.', 401);
  const { user, db } = who;

  let body: { trip_id?: string; image?: string; mime?: string };
  try {
    body = await req.json();
  } catch {
    return fail('Bad request');
  }
  if (!body.trip_id || !body.image) return fail('Add a photo first.');
  if (body.image.length > 9_000_000) return fail('That photo is too large. Try a screenshot instead.', 413);
  const mime = /^image\/(jpeg|png|webp|heic|heif)$/.test(body.mime ?? '') ? body.mime! : 'image/jpeg';

  const { data: trip } = await db.from('trips').select('id').eq('id', body.trip_id).maybeSingle();
  if (!trip) return fail("You're not part of this trip.", 403);
  if (!(await underQuota(user.id))) return fail("You've used today's AI limit for this test. Try again tomorrow.", 429);

  try {
    const { data } = await geminiJSON<Record<string, unknown>>({
      system: 'You read Indian travel tickets and booking confirmations (redBus, IRCTC, airlines, hotels, homestays). Copy values exactly as printed. Leave out anything you cannot read clearly. Never guess a PNR.',
      parts: [{ inlineData: { mimeType: mime, data: body.image } }, { text: 'Read the booking details from this image.' }],
      schema,
      tier: 'lite',
      maxTokens: 2000,
      temperature: 0,
    });
    await logCall(user.id, 'read-ticket', true);
    if (!data.readable) return fail("We couldn't find a ticket in that photo. Try a clearer screenshot.", 422);
    const s = (v: unknown, n = 120) => (v == null ? undefined : String(v).trim().slice(0, n) || undefined);
    const fields = {
      kind: KINDS.includes(String(data.kind)) ? data.kind : undefined,
      operator: s(data.operator),
      from: s(data.from, 80),
      to: s(data.to, 80),
      date: s(data.date, 40),
      depart: s(data.depart, 30),
      arrive: s(data.arrive, 30),
      seats: s(data.seats, 60),
      pnr: s(data.pnr, 40),
      amount: typeof data.amount === 'number' && data.amount > 0 ? Math.round(data.amount * 100) / 100 : undefined,
      passengers: typeof data.passengers === 'number' ? Math.round(data.passengers) : undefined,
    };
    return json({ fields });
  } catch (e) {
    await logCall(user.id, 'read-ticket', false);
    const msg = String((e as Error).message);
    console.error(`read-ticket failed: ${msg}`);
    return fail(msg.startsWith('quota') ? 'The free AI is busy right now. Try again in a few minutes.' : "Couldn't read that photo. Try again or enter the details yourself.", msg.startsWith('quota') ? 429 : 502);
  }
});
