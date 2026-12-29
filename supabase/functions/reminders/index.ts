// Phone reminders over web push. Three ways in:
//  - {action:'key'}  the public key a phone needs to turn reminders on (no sign-in needed)
//  - {action:'test'} a test reminder to the caller's own phones
//  - {action:'run'}  the timer, every 15 minutes: sends what's due (needs the server's own run key)
// Trip times are local times in India (the app is India-first), so "now" is worked out in IST.
import * as webpush from 'jsr:@negrel/webpush@0.5.0';
import { type Go, goDue } from './go.ts';
import { addDays, type Bk, clock, minutes, type Now, nudge, type Plan, rideOf } from './rides.ts';
import { admin, caller, cors, fail, json } from './shared.ts';

type Sub = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string };
type Msg = { title: string; body: string; url: string; tag: string };
type Trip = { id: string; title: string; destination: string | null; start_date: string | null; end_date: string | null; plan: Plan | null };
type Prefs = { day: boolean; travel: boolean; packing: boolean; settle: boolean; go: boolean };

const CONTACT = 'https://trip-companion-five.vercel.app';
const IST = 330; // minutes ahead of UTC

// ---------- keys ----------
let keyCache: CryptoKeyPair | null = null;
async function vapidKeys(): Promise<CryptoKeyPair> {
  if (keyCache) return keyCache;
  const db = admin();
  const { data } = await db.from('server_secrets').select('value').eq('name', 'vapid_keys').maybeSingle();
  if (data?.value) return (keyCache = await webpush.importVapidKeys(data.value as webpush.ExportedVapidKeys));
  const made = await webpush.generateVapidKeys({ extractable: true });
  await db.from('server_secrets').insert({ name: 'vapid_keys', value: await webpush.exportVapidKeys(made) });
  // Two first calls at once: keep whichever was saved first.
  const { data: saved } = await db.from('server_secrets').select('value').eq('name', 'vapid_keys').single();
  return (keyCache = await webpush.importVapidKeys(saved!.value as webpush.ExportedVapidKeys));
}

async function send(subs: Sub[], msg: Msg, urgent = false): Promise<number> {
  const server = await webpush.ApplicationServer.new({ contactInformation: CONTACT, vapidKeys: await vapidKeys() });
  const db = admin();
  let ok = 0;
  for (const s of subs) {
    try {
      await server
        .subscribe({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } })
        .pushTextMessage(JSON.stringify(msg), { ttl: urgent ? 1800 : 6 * 3600, urgency: urgent ? webpush.Urgency.High : webpush.Urgency.Normal });
      ok++;
      await db.from('push_subscriptions').update({ last_sent: new Date().toISOString() }).eq('id', s.id);
    } catch (e) {
      const status = e instanceof webpush.PushMessageError ? e.response.status : 0;
      // The phone turned notifications off or the browser dropped the subscription.
      if (status === 404 || status === 410) await db.from('push_subscriptions').delete().eq('id', s.id);
      else console.log('push failed', status || String(e).slice(0, 120));
    }
  }
  return ok;
}

// ---------- time ----------
function istNow(now = new Date()) {
  const t = new Date(now.getTime() + IST * 60_000);
  return { date: t.toISOString().slice(0, 10), mins: t.getUTCHours() * 60 + t.getUTCMinutes() };
}
const place = (t: Trip) => (t.destination ?? t.title).split(',')[0].trim();
const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

// ---------- what's due ----------
type Due = { user: string; trip: string; kind: keyof Prefs; ref: string; msg: Msg; urgent?: boolean };

/** Reminders due right now for one trip and its members. A slot stays open for a while so a late timer still sends. */
async function dueFor(trip: Trip, members: string[], bookings: Bk[], now: Now): Promise<Due[]> {
  const out: Due[] = [];
  const db = admin();
  const base = `/trip/${trip.id}`;
  const days = trip.plan?.days ?? [];
  const within = (at: number, open: number) => now.mins >= at && now.mins < at + open;

  // Morning of each trip day, 7:30 AM: what the day holds.
  const di = days.findIndex((d) => d.date === now.date);
  if (di >= 0 && within(450, 180)) {
    const items = days[di].items.filter((i) => i.kind !== 'travel' && i.kind !== 'free');
    const first = items[0];
    const body = first ? `First up: ${first.title}${minutes(first.time) != null ? ` at ${clock(minutes(first.time)!)}` : ''}. ${items.length} ${items.length === 1 ? 'stop' : 'stops'} today.` : 'Open today to see the plan.';
    for (const u of members) out.push({ user: u, trip: trip.id, kind: 'day', ref: now.date, msg: { title: `Day ${di + 1} in ${place(trip)}`, body, url: base, tag: `day-${trip.id}` } });
  }

  // The ride there and the ride home: in time to get to the stop, and once more just before it leaves.
  const there = rideOf(trip, bookings, false);
  const back = rideOf(trip, bookings, true);
  for (const [ref, r] of [['there', there], ['back', back]] as const) {
    const n = r && nudge(r, now);
    if (n) for (const u of members) out.push({ user: u, trip: trip.id, kind: 'travel', ref: n.slot === 'last' ? ref : `${ref}-${n.slot}`, urgent: n.slot !== 'eve', msg: { title: n.title, body: n.body, url: `${base}/travel`, tag: `travel-${trip.id}` } });
  }

  // Shorter rides on the trip's own days, 45 minutes before. The two big ones above aren't said twice.
  if (di >= 0)
    days[di].items.forEach((it, i) => {
      const at = minutes(it.time);
      if (it.kind !== 'travel' || at == null || now.mins < at - 45 || now.mins >= at - 5) return;
      if ([there, back].some((r) => r?.date === now.date && Math.abs(r.at - at) <= 45)) return;
      for (const u of members)
        out.push({ user: u, trip: trip.id, kind: 'travel', ref: `${now.date}-${i}`, urgent: true, msg: { title: `${it.title} at ${clock(at)}`, body: `In about ${Math.max(5, at - now.mins)} min. Times and tickets are on the trip.`, url: `${base}/travel`, tag: `travel-${trip.id}` } });
    });

  // Packing: 6 PM two days before leaving, and 7 PM the evening before if it still isn't done.
  const leave = there && trip.start_date && there.date < trip.start_date ? there.date : trip.start_date;
  const packSlot = leave === addDays(now.date, 2) && within(1080, 240) ? 'd2' : leave === addDays(now.date, 1) && within(1140, 180) ? 'd1' : null;
  if (packSlot) {
    const [{ data: items }, { data: checks }] = await Promise.all([
      db.from('packing_items').select('id, shared, bring_by').eq('trip_id', trip.id),
      db.from('packing_checks').select('item_id, user_id').eq('trip_id', trip.id),
    ]);
    const solo = members.length <= 1;
    for (const u of members) {
      const mine = (items ?? []).filter((i) => solo || !i.shared || i.bring_by === u);
      const done = mine.filter((i) => (checks ?? []).some((c) => c.item_id === i.id && c.user_id === (i.shared ? i.bring_by ?? c.user_id : u))).length;
      if (mine.length && done >= mine.length) continue;
      const when = packSlot === 'd2' ? 'in 2 days' : 'tomorrow';
      const body = mine.length ? `${done} of ${mine.length} things packed. Tickets and ID are on the list.` : 'Make the packing list in one tap, from your plan and the weather.';
      out.push({ user: u, trip: trip.id, kind: 'packing', ref: packSlot, msg: { title: `You leave for ${place(trip)} ${when}`, body, url: `${base}/packing`, tag: `packing-${trip.id}` } });
    }
  }

  // Settle up: 10 AM the day after the trip, for anyone who owes or is owed.
  if (trip.end_date && addDays(trip.end_date, 1) === now.date && within(600, 300)) {
    const [{ data: ex }, { data: st }] = await Promise.all([
      db.from('expenses').select('amount, paid_by, split').eq('trip_id', trip.id),
      db.from('settlements').select('from_user, to_user, amount').eq('trip_id', trip.id),
    ]);
    const bal = new Map<string, number>();
    const add = (u: string, v: number) => bal.set(u, (bal.get(u) ?? 0) + v);
    for (const e of ex ?? []) {
      add(e.paid_by, Number(e.amount));
      for (const s of (e.split ?? []) as { user_id: string; share: number }[]) add(s.user_id, -Number(s.share));
    }
    for (const s of st ?? []) {
      add(s.from_user, Number(s.amount));
      add(s.to_user, -Number(s.amount));
    }
    for (const u of members) {
      const b = bal.get(u) ?? 0;
      if (Math.abs(b) < 1) continue;
      const body = b < 0 ? `You owe ${inr(-b)}. Pay it from the app with any UPI app.` : `You get back ${inr(b)}. Ask the group from the app.`;
      out.push({ user: u, trip: trip.id, kind: 'settle', ref: 'end', msg: { title: `Settle up for ${place(trip)}`, body, url: `${base}/settle`, tag: `settle-${trip.id}` } });
    }
  }
  return out;
}

/** Trips waiting for enough people to say yes: the nudge the day before, time's up, and "It's on!". */
async function goReminders(): Promise<Due[]> {
  const db = admin();
  const now = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString();
  const H = 3600_000;
  const cols = 'trip_id, need, by, state, decided_at, trips(id, title, destination)';
  const [{ data: open }, { data: on }] = await Promise.all([
    db.from('trip_go').select(cols).eq('state', 'asking').gte('by', iso(now - 18 * H)).lte('by', iso(now + 24 * H)),
    db.from('trip_go').select(cols).eq('state', 'on').gte('decided_at', iso(now - 3 * H)),
  ]);
  const out: Due[] = [];
  for (const g of [...(open ?? []), ...(on ?? [])]) {
    const t = (Array.isArray(g.trips) ? g.trips[0] : g.trips) as { id: string; title: string; destination: string | null } | null;
    if (!t) continue;
    const [{ data: m }, { data: y }, { data: a }] = await Promise.all([
      db.from('trip_members').select('user_id, role').eq('trip_id', t.id),
      db.from('trip_yes').select('user_id, yes').eq('trip_id', t.id),
      db.from('trip_answers').select('user_id').eq('trip_id', t.id),
    ]);
    for (const d of goDue(g as unknown as Go, t, m ?? [], y ?? [], (a ?? []).map((x) => x.user_id as string), now))
      out.push({ user: d.user, trip: t.id, kind: 'go', ref: d.ref, msg: { title: d.title, body: d.body, url: d.url, tag: `go-${t.id}` } });
  }
  return out;
}

async function run(): Promise<{ trips: number; due: number; sent: number }> {
  const db = admin();
  const now = istNow();
  // Trips that start within 3 days (packing, an overnight bus the evening before) or ended yesterday (settle up).
  const { data: trips } = await db
    .from('trips')
    .select('id, title, destination, start_date, end_date, plan')
    .lte('start_date', addDays(now.date, 3))
    .gte('end_date', addDays(now.date, -1));
  let due: Due[] = await goReminders();
  for (const t of (trips ?? []) as Trip[]) {
    const [{ data: m }, { data: b }] = await Promise.all([
      db.from('trip_members').select('user_id').eq('trip_id', t.id),
      db.from('bookings').select('kind, title, status, details').eq('trip_id', t.id),
    ]);
    const members = (m ?? []).map((x) => x.user_id as string);
    if (members.length) due = due.concat(await dueFor(t, members, (b ?? []) as Bk[], now));
  }
  if (!due.length) return { trips: trips?.length ?? 0, due: 0, sent: 0 };

  const users = [...new Set(due.map((d) => d.user))];
  const [{ data: subs }, { data: prefs }] = await Promise.all([
    db.from('push_subscriptions').select('id, user_id, endpoint, p256dh, auth').in('user_id', users),
    db.from('reminder_prefs').select('user_id, day, travel, packing, settle, go').in('user_id', users),
  ]);
  const pref = new Map((prefs ?? []).map((p) => [p.user_id as string, p as unknown as Prefs]));
  let sent = 0;
  for (const d of due) {
    const mine = (subs ?? []).filter((s) => s.user_id === d.user) as Sub[];
    if (!mine.length) continue;
    if (pref.get(d.user) && !pref.get(d.user)![d.kind]) continue;
    // Record first, so a second timer run at the same moment can't send it twice.
    const { data: fresh } = await db.from('reminder_log').upsert({ user_id: d.user, trip_id: d.trip, kind: d.kind, ref: d.ref }, { onConflict: 'user_id,trip_id,kind,ref', ignoreDuplicates: true }).select('user_id');
    if (!fresh?.length) continue;
    sent += await send(mine, d.msg, d.urgent);
  }
  return { trips: trips?.length ?? 0, due: due.length, sent };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail('POST only', 405);
  let body: { action?: string } = {};
  try {
    body = await req.json();
  } catch {
    return fail('Bad request');
  }
  try {
    if (body.action === 'key') {
      const raw = await crypto.subtle.exportKey('raw', (await vapidKeys()).publicKey);
      const key = btoa(String.fromCharCode(...new Uint8Array(raw))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      return json({ key });
    }
    if (body.action === 'test') {
      const me = await caller(req);
      if (!me) return fail('Sign in first', 401);
      const { data: subs } = await admin().from('push_subscriptions').select('id, user_id, endpoint, p256dh, auth').eq('user_id', me.user.id);
      if (!subs?.length) return fail('Reminders are not on for this phone yet');
      const n = await send(subs as Sub[], { title: 'Reminders are on', body: 'This is how trip reminders will look on this phone.', url: '/reminders', tag: 'test' });
      return json({ sent: n });
    }
    if (body.action === 'run') {
      const { data } = await admin().from('server_secrets').select('value').eq('name', 'reminders_run_key').single();
      if (!data || req.headers.get('x-run-key') !== data.value) return fail('Not allowed', 403);
      return json(await run());
    }
    return fail('Unknown action');
  } catch (e) {
    console.log('reminders error', String(e).slice(0, 200));
    return fail('Something went wrong', 500);
  }
});
