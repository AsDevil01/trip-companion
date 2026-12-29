// Trip AI: answers questions in a trip's chat and makes the changes people ask for — activities, days, dates,
// people, the way to travel, the stay and its filters, bookings and expenses, or a new place (planned again).
// Planners' changes apply at once with Undo; deleting expenses, changing booked things and changes asked by
// members wait for a planner's tap.
import { admin, askAI, caller, cors, fail, json, logCall, underQuota } from './shared.ts';
import { applyOps, type BookingRow, type ExpenseRow, ITEM_KINDS, type Member, mend, type Op, OPS, snapshot, type State, type TripRow } from './ops.ts';
import { findMore } from './more.ts';
import { chatLine, claimsDone, isQuestion, isThanks } from './words.ts';

const itemSchema = {
  type: 'object',
  properties: {
    time: { type: 'string', description: 'Like "2:00 PM"' },
    title: { type: 'string' },
    kind: { type: 'string', enum: ITEM_KINDS },
    place: { type: 'string' },
    duration: { type: 'string' },
    cost_per_person: { type: 'integer' },
    note: { type: 'string' },
  },
  required: ['time', 'title', 'kind'],
};

const schema = {
  type: 'object',
  properties: {
    answer: {
      type: 'string',
      description: 'Plain text, 1–6 short sentences. Bullet lines may start with "• ".',
    },
    basis: { type: 'string', enum: ['plan', 'general', 'mixed'] },
    changes: {
      type: 'array',
      description: 'Edits to make now. Empty when nothing should change.',
      items: {
        type: 'object',
        properties: {
          op: { type: 'string', enum: OPS },
          day: { type: 'integer', description: 'Day number, 1 = D1' },
          item: { type: 'string', description: 'Item ref like D2.3' },
          to_day: { type: 'integer' },
          time: { type: 'string' },
          title: { type: 'string' },
          kind: { type: 'string', enum: ITEM_KINDS },
          place: { type: 'string' },
          duration: { type: 'string' },
          cost_per_person: { type: 'integer' },
          note: { type: 'string' },
          items: { type: 'array', items: itemSchema },
          label: { type: 'string' },
          start_date: { type: 'string', description: 'YYYY-MM-DD' },
          end_date: { type: 'string', description: 'YYYY-MM-DD' },
          travellers: { type: 'integer' },
          rooms: { type: 'integer', description: 'Rooms to stay in, all together' },
          budget_per_person: { type: 'integer' },
          trip_title: { type: 'string' },
          option: { type: 'string', description: 'T1, B2 or S1' },
          booking: { type: 'string', description: 'K1' },
          status: { type: 'string', enum: ['to_book', 'booked', 'not_needed'] },
          expense: { type: 'string', description: 'E1' },
          amount: { type: 'number' },
          paid_by: { type: 'string', description: 'M1' },
          split_with: { type: 'array', items: { type: 'string' } },
          category: {
            type: 'string',
            enum: ['food', 'travel', 'stay', 'activity', 'other'],
          },
          mode: {
            type: 'string',
            enum: ['bus', 'train', 'flight', 'drive', 'cab'],
          },
          which: { type: 'string', enum: ['there', 'back', 'both'] },
          food: { type: 'string', enum: ['veg', 'any'] },
          pace: { type: 'string', enum: ['relaxed', 'packed'] },
          max_price_per_night: {
            type: 'integer',
            description: 'Per room, rupees; 0 clears it',
          },
          breakfast: { type: 'boolean' },
          free_cancellation: { type: 'boolean' },
          sort: { type: 'string', enum: ['top', 'price', 'rating'] },
          destination: { type: 'string' },
          start_city: { type: 'string' },
        },
        required: ['op'],
      },
    },
    choices: {
      type: 'array',
      items: { type: 'string' },
      description: 'Up to 4 short tappable replies when you need the person to pick',
    },
  },
  required: ['answer', 'basis', 'changes'],
};

const SYSTEM = `You are Trip AI inside a group trip-planning app in India. You help with this trip: places, food, stays, travel, timings, costs, packing, and making changes to the plan.
You can change the trip directly. Put every edit in "changes" using the refs from the snapshot (D2 = day 2, D2.3 = its 3rd item, T1/B1 = ways there/back, S1 = stays, K1 = bookings, E1 = expenses, M1 = people):
- add_item (day, time, title, kind, optional place/duration/cost_per_person/note), update_item (item + fields to change), move_item (item, to_day, optional time), remove_item (item)
- replace_day (day, items = the complete new list, optional label) for "redo day 2", "make it relaxed", or many edits to one day
- set_trip (start_date and end_date together, travellers = everyone going, rooms = only when they say how many rooms they want, budget_per_person, food = veg/any, pace = relaxed/packed, trip_title)
- set_travel (mode = bus/train/flight/drive/cab, which = there/back/both) for "go by train", "let's fly instead", "we'll drive": the app picks the best option of that mode and finds some if the plan has none. "Come back by train" is {"op":"set_travel","mode":"train","which":"back"}
- choose_option (option = T2, B1 or S2) to switch to one specific way there, way back or stay
- set_stay_filters (max_price_per_night, breakfast, free_cancellation, sort) for "hotels under 3k", "with breakfast", "cheapest first"; it also sets the filters on the Stays screen
- change_place (destination and/or start_city) for "let's go to Gokarna instead", "we're starting from Mysuru": the whole trip is planned again for the new place, keeping dates, people, budget and preferences
- set_booking (booking, status) when someone says they booked something or it isn't needed
- add_expense (title, amount in rupees, paid_by, split_with = people refs; omit split_with to split among everyone), remove_expense (expense)
Rules for changes:
- Only say something changed if it is in "changes"; the app applies them and shows Undo. Say what you changed in one line ("Moved lunch to 2 PM on day 2.").
- Keep realistic times and travel between places; keep meals; don't touch booked travel unless asked.
- "I paid 1200 for dinner" means add_expense paid by the person asking. "Make it cheaper" or other vague asks: suggest 2–4 concrete options in "choices" instead of guessing.
- Only fill the fields of the change you are making. Never rename the trip unless asked.
- Answer only the message after "asks:". The recent chat is background: don't answer older questions in it. The snapshot is the plan as it is now; a suggestion that wasn't applied, or a change that was undone, is not in it, so leave it out unless they ask for it now ("yes", "go with that one").
- One message can hold several changes ("4 of us, by train, and veg food" is set_trip + set_travel). Make all of them.
- A question or an ask for ideas ("what should we drop?", "should we skip the fort?", "suggest a lunch place near the falls") is not a go-ahead: answer it, and put the change you'd recommend in "changes". The app shows it as a suggestion to apply with one tap, so say "I'd suggest …" and never that it is done. Only a clear request ("drop the fort", "can you move lunch to 2 PM") is made at once.
- For a planner, every change asked for plainly is made at once and can be undone. Deleting expenses, changing something already booked (the snapshot says which bookings are booked), and plan changes asked by a member (not a planner) are sent as a suggestion a planner applies with one tap: for those say "I've suggested …" and never claim it is done.
- For change_place say you're making a new plan for the place; don't add other edits to the old days.
- You can't change who is in the trip (Invite screen) or delete the trip.
For questions, answer briefly and concretely in plain text from the plan first. For general facts (timings, fees, weather, distances) say they are typical and suggest checking. Never invent live prices or availability. Money is in rupees.
The ways to travel are kinds of ride with their usual times and prices; only one marked (timetable) is a real train. Never name a bus company or an airline, and never give a time or fare as certain, unless it is booked or from the timetable: say "an AC sleeper bus, usually around 10:30 PM", and that the booking site has the exact ones for their date.
Who has said yes to the trip is in the snapshot, and anyone can ask about it. What people answered in private is not: their budget, whether the dates suit them, and what they won't do. You can't see it and nobody in the trip can. If someone asks, say that, and that the Plan tab shows whether the trip fits everyone. Never guess whose answer something was.
When there is no plan yet, leave "changes" empty. Talk about places and dates freely; a planner gets three trips that fit everyone with "Find trips that fit" on the Plan tab, once enough people have answered.
Stay on travel. Romantic plans for couples (candlelit dinners, honeymoon stays) are fine. Politely decline anything unrelated to travel (homework, coding, other chat), sexual content, and anything harmful or illegal, in one sentence, and offer trip help instead.
Set basis to "plan", "general" or "mixed" depending on where the answer comes from.`;

const str = (v: unknown, max = 200) =>
  String(v ?? '')
    .trim()
    .slice(0, max);
/** Same JSON regardless of key order, so what was written can be compared with what is there now. */
const canon = (x: unknown): string =>
  x === null || typeof x !== 'object'
    ? JSON.stringify(x ?? null)
    : Array.isArray(x)
      ? `[${x.map(canon).join(',')}]`
      : `{${Object.keys(x as object)
          .sort()
          .map((k) => `${JSON.stringify(k)}:${canon((x as Record<string, unknown>)[k])}`)
          .join(',')}}`;

const TRIP_FIELDS = 'id,title,destination,start_city,start_date,end_date,travellers,budget_per_person,theme,request,plan,updated_at';
const BOOKING_FIELDS = 'id,kind,title,status,status_source,details,amount,paid_by';

async function load(tripId: string) {
  const a = admin();
  const [{ data: trip }, { data: members }, { data: bookings }, { data: expenses }, { data: go }, { data: yes }] = await Promise.all([
    a.from('trips').select(TRIP_FIELDS).eq('id', tripId).maybeSingle(),
    a.from('trip_members').select('user_id,role,joined_at').eq('trip_id', tripId).order('joined_at'),
    a.from('bookings').select(BOOKING_FIELDS).eq('trip_id', tripId).order('sort').order('created_at'),
    a.from('expenses').select('id,title,category,amount,paid_by,split,created_by').eq('trip_id', tripId).order('created_at'),
    a.from('trip_go').select('need,by,state').eq('trip_id', tripId).maybeSingle(),
    a.from('trip_yes').select('user_id,yes').eq('trip_id', tripId),
  ]);
  const ids = (members ?? []).map((m) => m.user_id);
  const { data: profiles } = ids.length ? await a.from('profiles').select('id,name').in('id', ids) : { data: [] };
  const names = new Map((profiles ?? []).map((p: { id: string; name: string | null }) => [p.id, p.name || 'Guest']));
  return {
    trip,
    go: go ? { ...go, yes: yes ?? [] } : null,
    members: (members ?? []).map((m) => ({
      user_id: m.user_id,
      role: m.role,
      name: names.get(m.user_id) ?? 'Guest',
    })) as Member[],
    bookings: (bookings ?? []).map((b) => ({
      ...b,
      amount: b.amount == null ? null : Number(b.amount),
    })) as BookingRow[],
    expenses: (expenses ?? []).map((e) => ({
      ...e,
      amount: Number(e.amount),
    })) as ExpenseRow[],
  };
}

type Loaded = Awaited<ReturnType<typeof load>>;
const tripRow = (t: NonNullable<Loaded['trip']>): TripRow => ({
  title: t.title,
  start_date: t.start_date,
  end_date: t.end_date,
  travellers: t.travellers,
  budget_per_person: t.budget_per_person,
  plan: t.plan,
  request: t.request ?? {},
});

/**
 * Writes the outcome. Returns the change record, or null when the trip changed underneath (someone else edited it
 * while the AI was thinking).
 */
async function commit(tripId: string, before: Loaded, out: State, actor: string, summary: string, changes: string[], ops: Op[]) {
  const a = admin();
  const t = before.trip!;
  const next = out.trip;
  const tripPatch = {
    title: next.title,
    start_date: next.start_date,
    end_date: next.end_date,
    travellers: next.travellers,
    budget_per_person: next.budget_per_person,
    plan: next.plan,
    request: next.request ?? {},
  };
  const { data: updated } = await a.from('trips').update(tripPatch).eq('id', tripId).eq('updated_at', t.updated_at).select('id');
  if (!updated?.length) return null;
  const changedBookings = out.bookings.filter((b) => {
    const old = before.bookings.find((x) => x.id === b.id);
    return old && canon(old) !== canon(b);
  });
  for (const b of changedBookings)
    await a
      .from('bookings')
      .update({
        kind: b.kind,
        title: b.title,
        status: b.status,
        status_source: b.status_source,
        details: b.details,
        amount: b.amount,
        paid_by: b.paid_by,
      })
      .eq('id', b.id);
  const added: string[] = [];
  for (const e of out.addExpenses) {
    const { data } = await a
      .from('expenses')
      .insert({ trip_id: tripId, ...e, created_by: actor })
      .select('id')
      .single();
    if (data) added.push(data.id);
  }
  for (const e of out.removeExpenses) await a.from('expenses').delete().eq('id', e.id);
  const { data: op } = await a
    .from('trip_ops')
    .insert({
      trip_id: tripId,
      actor_id: actor,
      summary,
      changes,
      ops,
      before: {
        trip: tripRow(t),
        bookings: before.bookings.filter((b) => changedBookings.some((c) => c.id === b.id)),
        removed_expenses: out.removeExpenses,
      },
      after: {
        trip: tripPatch,
        bookings: changedBookings,
        added_expenses: added,
      },
    })
    .select('id')
    .single();
  return (op?.id as string | undefined) ?? '';
}

const canEdit = (role?: string) => role === 'owner' || role === 'planner';

// A suggestion waits for a planner, and the plan can change meanwhile. Each ref is stored with what it pointed at
// (an item's day and name, an expense or booking id) so it can be found again when the suggestion is applied.
type Pinned = Op & {
  _item?: { title: string; day: number };
  _expense?: string;
  _booking?: string;
};
function pin(ops: Op[], s: Loaded): Pinned[] {
  const days = s.trip!.plan?.days ?? [];
  return ops.map((o) => {
    const p: Pinned = { ...o };
    const m = /^D(\d+)\.(\d+)$/i.exec(String(o.item ?? '').trim());
    const it = m ? days[Number(m[1]) - 1]?.items?.[Number(m[2]) - 1] : null;
    if (m && it) p._item = { title: it.title, day: Number(m[1]) };
    const e = /^E(\d+)$/i.exec(String(o.expense ?? '').trim());
    if (e) p._expense = s.expenses[Number(e[1]) - 1]?.id;
    const k = /^K(\d+)$/i.exec(String(o.booking ?? '').trim());
    if (k) p._booking = s.bookings[Number(k[1]) - 1]?.id;
    return p;
  });
}
/** Turns stored refs back into refs for the plan as it is now; null when something they pointed at is gone. */
function repin(ops: Pinned[], s: Loaded, unchanged: boolean): Op[] | null {
  const days: { items: { title: string }[] }[] = s.trip!.plan?.days ?? [];
  const out: Op[] = [];
  for (const o of ops) {
    const { _item, _expense, _booking, ...op } = o;
    if (_item) {
      const order = [_item.day - 1, ...days.map((_, i) => i).filter((i) => i !== _item.day - 1)];
      let ref: string | null = null;
      for (const i of order) {
        const j = days[i]?.items.findIndex((x) => x.title === _item.title) ?? -1;
        if (j >= 0) {
          ref = `D${i + 1}.${j + 1}`;
          break;
        }
      }
      if (!ref) return null;
      op.item = ref;
    } else if (op.item && !unchanged) return null;
    if (_expense) {
      const i = s.expenses.findIndex((x) => x.id === _expense);
      if (i < 0) return null;
      op.expense = `E${i + 1}`;
    } else if (op.expense && !unchanged) return null;
    if (_booking) {
      const i = s.bookings.findIndex((x) => x.id === _booking);
      if (i < 0) return null;
      op.booking = `K${i + 1}`;
    } else if (op.booking && !unchanged) return null;
    out.push(op);
  }
  return out;
}

export async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail('Use POST', 405);
  const who = await caller(req);
  if (!who) return fail('Please reload the app and try again.', 401);
  const { user, db } = who;

  let body: {
    action?: string;
    trip_id?: string;
    text?: string;
    private?: boolean;
    message_id?: string;
    op_id?: string;
    which?: string;
    mode?: string;
  };
  try {
    body = await req.json();
  } catch {
    return fail('Bad request');
  }
  const a = admin();

  // ---------- undo ----------
  if (body.action === 'undo') {
    const { data: op } = await db.from('trip_ops').select('*').eq('id', str(body.op_id, 40)).maybeSingle();
    if (!op) return fail('That change is gone.', 404);
    const state = await load(op.trip_id);
    const role = state.members.find((m) => m.user_id === user.id)?.role;
    if (op.actor_id !== user.id && !canEdit(role)) return fail('Only the person who asked, or a planner, can undo this.', 403);
    if (op.status === 'undone') return json({ ok: true });
    const t = state.trip! as Record<string, unknown> & NonNullable<Loaded['trip']>;
    // Compare and restore the same fields the change wrote (older changes didn't keep the trip's request).
    const keys = Object.keys(op.after.trip ?? {});
    const now = Object.fromEntries(keys.map((k) => [k, t[k] ?? (k === 'request' ? {} : null)]));
    const bookingsMoved = (op.after.bookings as BookingRow[]).some((b) => {
      const cur = state.bookings.find((x) => x.id === b.id);
      return !cur || canon({ ...cur, amount: undefined, paid_by: undefined }) !== canon({ ...b, amount: undefined, paid_by: undefined });
    });
    // Options added later ("Show more ways to go") don't block undoing a change that didn't pick an option.
    const pickedOption = ((op.ops ?? []) as Op[]).some((o) => o.op === 'choose_option' || o.op === 'set_travel' || o.op === 'change_place');
    const noLists = (x: { plan?: Record<string, unknown> }) => ({
      ...x,
      plan: {
        ...(x.plan ?? {}),
        getting_there: null,
        getting_back: null,
        stays: null,
      },
    });
    const same = canon(now) === canon(op.after.trip) || (!pickedOption && canon(noLists(now)) === canon(noLists(op.after.trip)));
    if (!same || bookingsMoved) return fail('The plan has changed since then, so this can’t be undone automatically. Ask Trip AI to change it back.', 409);
    const prev = op.before.trip as TripRow & Record<string, unknown>;
    const plan = pickedOption
      ? prev.plan
      : {
          ...prev.plan,
          getting_there: t.plan?.getting_there,
          getting_back: t.plan?.getting_back,
          stays: t.plan?.stays,
        };
    await a
      .from('trips')
      .update({
        ...Object.fromEntries(keys.filter((k) => k in prev).map((k) => [k, prev[k]])),
        plan,
      })
      .eq('id', op.trip_id);
    // A trip planned again for a new place replaced its open bookings: put the old ones back.
    if ((op.after.added_bookings ?? []).length) await a.from('bookings').delete().in('id', op.after.added_bookings).neq('status', 'booked');
    for (const b of (op.before.removed_bookings ?? []) as Record<string, unknown>[]) await a.from('bookings').upsert({ ...b, trip_id: op.trip_id });
    for (const b of op.before.bookings as BookingRow[]) {
      const after = (op.after.bookings as BookingRow[]).find((x) => x.id === b.id);
      // What was paid comes back only if this change took it off (someone may have filled it in since).
      const paid = after && (after.amount !== b.amount || after.paid_by !== b.paid_by) ? { amount: b.amount, paid_by: b.paid_by } : {};
      await a
        .from('bookings')
        .update({ kind: b.kind, title: b.title, status: b.status, status_source: b.status_source, details: b.details, ...paid })
        .eq('id', b.id);
    }
    if ((op.after.added_expenses ?? []).length) await a.from('expenses').delete().in('id', op.after.added_expenses);
    for (const e of (op.before.removed_expenses ?? []) as ExpenseRow[])
      await a.from('expenses').upsert({
        ...e,
        trip_id: op.trip_id,
        created_by: e.created_by ?? op.actor_id,
      });
    await a.from('trip_ops').update({ status: 'undone', undone_by: user.id }).eq('id', op.id);
    if (op.message_id) {
      const { data: m } = await a.from('messages').select('payload').eq('id', op.message_id).maybeSingle();
      if (m)
        await a
          .from('messages')
          .update({
            payload: {
              ...(m.payload ?? {}),
              status: 'undone',
              undone_by: user.id,
            },
          })
          .eq('id', op.message_id);
    }
    return json({ ok: true });
  }

  // ---------- apply a suggested change ----------
  if (body.action === 'apply') {
    const { data: msg } = await db.from('messages').select('id,trip_id,kind,payload').eq('id', str(body.message_id, 40)).maybeSingle();
    const p = msg?.payload as {
      v?: number;
      ops?: Op[];
      summary?: string;
      changes?: string[];
      status?: string;
      base?: string;
      requested_by?: string;
    } | null;
    if (!msg || msg.kind !== 'proposal' || p?.v !== 2) return fail('That suggestion is gone.', 404);
    if (p.status !== 'pending') return json({ ok: true });
    const state = await load(msg.trip_id);
    const role = state.members.find((m) => m.user_id === user.id)?.role;
    if (!canEdit(role)) return fail('A planner can apply this.', 403);
    // A new place is planned again by the app (it takes a while); the suggestion closes when that is done.
    if ((p as { replan?: unknown }).replan)
      return json({
        ok: true,
        replan: (p as { replan?: unknown }).replan,
        message_id: msg.id,
      });
    // The plan may have changed since: find the same items again by name.
    const ops = repin((p.ops ?? []) as Pinned[], state, state.trip!.updated_at === p.base);
    if (!ops) return fail('The plan has changed since this was suggested. Ask Trip AI again.', 409);
    const out = applyOps(state as never, ops, state.members, p.requested_by ?? user.id);
    if (!out.changes.length) return fail('Nothing left to change.', 409);
    const opId = await commit(msg.trip_id, state, out.state, p.requested_by ?? user.id, p.summary ?? 'Change', out.changes, ops);
    if (opId === null) return fail('The plan just changed. Try again.', 409);
    await a
      .from('messages')
      .update({
        kind: 'action',
        payload: {
          ...p,
          status: 'applied',
          op_id: opId,
          applied_by: user.id,
          changes: out.changes,
        },
      })
      .eq('id', msg.id);
    if (opId) await a.from('trip_ops').update({ message_id: msg.id }).eq('id', opId);
    return json({ ok: true, changes: out.changes });
  }

  // ---------- more ways to travel or stay ----------
  if (body.action === 'more') {
    const which = body.which === 'back' ? 'back' : body.which === 'stay' ? 'stay' : 'there';
    const mode = which !== 'stay' && ['bus', 'train', 'flight', 'cab'].includes(String(body.mode)) ? String(body.mode) : null;
    const { data: visible } = await db.from('trips').select('id').eq('id', str(body.trip_id, 40)).maybeSingle();
    if (!visible) return fail("You're not part of this trip.", 403);
    if (!(await underQuota(user.id))) return fail("You've used today's AI limit for this test. Try again tomorrow.", 429);
    const state = await load(visible.id);
    const t = state.trip!;
    const plan = t.plan ?? {};
    try {
      const { listKey, fresh } = await findMore(t, which, mode, user.id, 60_000);
      if (!fresh.length) return json({ ok: true, added: 0 });
      // Only the list grows; nothing chosen changes, so this needs no Undo or planner.
      const { data: cur } = await a.from('trips').select('plan').eq('id', t.id).single();
      const next = {
        ...(cur?.plan ?? plan),
        [listKey]: [...((cur?.plan ?? plan)[listKey] ?? []), ...fresh],
      };
      await a.from('trips').update({ plan: next }).eq('id', t.id);
      return json({ ok: true, added: fresh.length });
    } catch (e) {
      const msg = String((e as Error).message);
      await logCall(user.id, 'trip-ai', false, { error: msg });
      return fail(msg.startsWith('quota') ? 'The free AI is busy right now. Try again in a minute.' : "Couldn't find more options right now. Try again.", msg.startsWith('quota') ? 429 : 502);
    }
  }

  // ---------- ask ----------
  const t0 = Date.now();
  const text = str(body.text, 1200);
  if (!body.trip_id || !text) return fail('Ask a question first.');
  // Row-level security makes sure the caller is in this trip.
  const { data: visible } = await db.from('trips').select('id').eq('id', body.trip_id).maybeSingle();
  if (!visible) return fail("You're not part of this trip.", 403);
  if (!(await underQuota(user.id))) return fail("You've used today's AI limit for this test. Try again tomorrow.", 429);

  let state = await load(body.trip_id);
  const trip = state.trip!;
  const me = state.members.find((m) => m.user_id === user.id);
  const { data: recent } = await a.from('messages').select('user_id,kind,body,visible_to,created_at,status:payload->>status').eq('trip_id', trip.id).order('created_at', { ascending: false }).limit(12);
  const nameOf = new Map(state.members.map((m) => [m.user_id, m.name]));
  // This message is asked on its own below, so it isn't repeated here, and what came after it has its own turn.
  const asked = (recent ?? []).findIndex((m) => m.kind === 'user' && m.user_id === user.id && str(m.body, 1200).endsWith(text));
  const chat = (recent ?? [])
    .filter((m, i) => i > asked && (!m.visible_to || m.visible_to === user.id))
    .reverse()
    .map((m) => chatLine(m, nameOf.get(m.user_id) ?? 'Someone'));
  const snap = snapshot({
    trip: tripRow(trip),
    bookings: state.bookings,
    expenses: state.expenses,
    members: state.members,
    me: user.id,
    destination: trip.destination,
    startCity: trip.start_city,
    go: state.go,
  });
  const prefs = trip.plan?.summary ? `Plan summary: ${trip.plan.summary}` : '';

  let out: {
    answer: string;
    basis: string;
    changes?: Op[];
    choices?: string[];
  };
  let model = '';
  try {
    const r = await askAI<typeof out>({
      task: 'chat',
      system: SYSTEM,
      parts: [
        {
          text: `Today is ${new Date().toISOString().slice(0, 10)}.\n${snap}\n${prefs}\n\nRecent chat (background):\n${chat.join('\n') || '(none)'}\n\n${me?.name ?? 'Guest'} (${me?.role === 'owner' || me?.role === 'planner' ? 'planner' : 'member'}) asks: ${text}`,
        },
      ],
      schema,
      maxTokens: 4000,
      temperature: 0.3,
      deadlineMs: 90_000,
    });
    out = r.data;
    model = r.model;
    await logCall(user.id, 'trip-ai', true, { model: r.model, ms: r.ms });
  } catch (e) {
    const msg = String((e as Error).message);
    await logCall(user.id, 'trip-ai', false, { error: msg });
    console.error(`trip-ai failed: ${msg}`);
    return fail(msg.startsWith('quota') ? 'The free AI is busy right now. Try again in a minute.' : "Trip AI couldn't answer that. Try asking another way.", msg.startsWith('quota') ? 429 : 502);
  }

  // A question asks for advice, not an edit: whatever the AI would change waits on a tap, even for a planner.
  // "Can you / could you / please …" is a request, so it still goes straight in.
  const asksOnly = isQuestion(text);
  const renameAsked = /\b(rename|name|title|call (it|the trip))\b/i.test(text);
  const roomsAsked = /\b(rooms?|kamr[aeo]\w*)\b/i.test(text);
  const given = (Array.isArray(out.changes) ? out.changes : []).filter((o) => o && (OPS as readonly string[]).includes(o.op)).map((o) => ({ ...o, ...(o.op === 'set_trip' && !renameAsked ? { trip_title: undefined } : {}), ...(roomsAsked ? {} : { rooms: undefined }) }));
  // Without a plan there is nothing to change yet: whatever it wrote there is dropped.
  const ops = trip.plan ? mend(given, asksOnly ? '' : text, String(out.answer ?? ''), trip.travellers, `${trip.destination ?? ''} ${trip.start_city ?? ''}`) : [];
  let result = ops.length ? applyOps(state as never, ops, state.members, user.id) : null;
  // "Go by train" when the plan has no train yet: find some, save them, and make the change again.
  const missing: string[] = [];
  if (result?.needMore.length) {
    const lists: Record<string, Record<string, unknown>[]> = {};
    for (const need of result.needMore) {
      const left = 140_000 - (Date.now() - t0);
      if (left < 15_000) {
        missing.push(`${need.mode} ${need.which === 'there' ? 'there' : 'back'}`);
        continue;
      }
      try {
        const { listKey, fresh } = await findMore(state.trip, need.which, need.mode, user.id, Math.min(45_000, left - 10_000));
        const ofMode = fresh.filter((o) => o.mode === need.mode);
        if (ofMode.length) lists[listKey] = [...(lists[listKey] ?? []), ...ofMode];
        else missing.push(`${need.mode} ${need.which === 'there' ? 'there' : 'back'}`);
      } catch (e) {
        console.error(`trip-ai more: ${String((e as Error).message).slice(0, 200)}`);
        missing.push(`${need.mode} ${need.which === 'there' ? 'there' : 'back'}`);
      }
    }
    if (Object.keys(lists).length) {
      // Like "Show more ways to go": the lists only grow, so this is saved straight away.
      const { data: cur } = await a.from('trips').select('plan').eq('id', trip.id).single();
      const plan = cur?.plan ?? trip.plan;
      await a
        .from('trips')
        .update({
          plan: {
            ...plan,
            ...Object.fromEntries(Object.entries(lists).map(([k, v]) => [k, [...(plan[k] ?? []), ...v]])),
          },
        })
        .eq('id', trip.id);
      state = await load(trip.id);
      result = applyOps(state as never, ops, state.members, user.id);
    }
  }
  if (result?.problems.length) console.error(`trip-ai skipped: ${result.problems.join('; ')}`);
  const choices = (Array.isArray(out.choices) ? out.choices : [])
    .map((c) => str(c, 60))
    .filter(Boolean)
    .slice(0, 4);
  let answer = str(out.answer, 3000) || "I'm not sure about that one.";

  // Decide how the change lands: at once with Undo, or as a suggestion a planner applies.
  let landing: 'applied' | 'suggested' | 'conflict' | null = null;
  let opId: string | null | undefined;
  const replan = result?.replan ?? null;
  if (missing.length) answer += `\n\nI couldn't find ${missing.map((m) => m.replace(/^(\w+) (there|back)$/, (_, mo, w) => `a ${mo === 'drive' ? 'road' : mo} option ${w === 'there' ? 'for getting there' : 'for the way back'}`)).join(' or ')} right now. Try "Show more ways to go" on the booking.`;
  const summary = str(result && result.changes.length > 1 ? `${result.changes[0]} + ${result.changes.length - 1} more` : (result?.changes[0] ?? ''), 160);
  if (result?.changes.length) {
    const direct = !asksOnly && ((canEdit(me?.role) && !result.big) || (result.memberSafe && me?.role !== 'viewer'));
    if (direct) {
      opId = await commit(
        trip.id,
        state,
        result.state,
        user.id,
        summary,
        result.changes,
        ops.filter((o) => o.op !== 'change_place'),
      );
      landing = opId === null ? 'conflict' : 'applied';
    } else landing = 'suggested';
  } else if (ops.length && !replan && !missing.length && !result?.unchanged) {
    answer += "\n\n(I couldn't make that change in the plan. Try saying which day and item.)";
  }
  // A new place: a planner's app plans the trip again right away; a member's ask becomes a suggestion.
  let replanLanding: 'now' | 'suggested' | null = null;
  if (replan && landing !== 'conflict') {
    if (canEdit(me?.role) && !asksOnly) replanLanding = 'now';
    else if (me?.role !== 'viewer') {
      replanLanding = 'suggested';
      const where = replan.destination ? `for ${replan.destination}` : `from ${replan.start_city}`;
      await a.from('messages').insert({
        trip_id: trip.id,
        user_id: user.id,
        kind: 'proposal',
        body: `Plan the trip again ${where}`,
        payload: {
          v: 2,
          summary: `Plan the trip again ${where}`,
          changes: [`New plan ${where}`],
          ops: [],
          replan,
          base: trip.updated_at,
          status: 'pending',
          requested_by: user.id,
          big: true,
        },
      });
      if (!/suggest/i.test(answer)) answer += '\n\nI’ve sent this to the planners as a suggestion.';
    }
  }
  // The model may word a change that waits for a tap as done; say plainly what is lined up instead.
  const bare: Record<string, string> = { removed: 'remove', dropped: 'drop', moved: 'move', added: 'add', changed: 'change', replaced: 'replace', swapped: 'swap', updated: 'update', cut: 'cut' };
  if (landing === 'suggested' && asksOnly) answer = answer.replace(/\bI(?:'|’)ve (removed|dropped|moved|added|changed|replaced|swapped|updated|cut)\b/gi, (_m, v: string) => `I'd ${bare[v.toLowerCase()]}`);
  if (landing === 'suggested' && canEdit(me?.role) && !asksOnly && !/suggest|apply|confirm/i.test(answer)) answer = `I've lined up the change below.`;
  if (landing === 'suggested' && asksOnly) answer += `\n\nNothing has changed yet. ${canEdit(me?.role) ? 'Tap Apply below if you want this change.' : 'A planner can apply this with one tap.'}`;
  else if (landing === 'suggested' && canEdit(me?.role)) answer += `\n\nTap Apply below to make this change${result?.why.length ? `: ${result.why.join(' and ')}, so I'm checking first` : ''}.`;
  else if (landing === 'suggested' && !/suggest/i.test(answer)) answer += '\n\nI’ve sent this to the planners as a suggestion.';
  // Part of what was asked couldn't be used: never let the answer pass for all of it.
  if ((landing === 'applied' || landing === 'suggested') && result?.problems.length) answer += `\n\nNot all of that went through: only what's listed below ${landing === 'applied' ? 'changed' : 'is ready to apply'}. Ask me again for the rest.`;
  // "I've updated the rooms", with nothing to show for it: say so plainly.
  if (!asksOnly && !ops.length && claimsDone(answer) && !isThanks(text)) answer += /\b(undo|revert|back to how|change (it|that) back)\b/i.test(text) ? '\n\nNothing has changed yet, though. To take a change back, tap Undo on its card.' : '\n\nNothing in the plan has changed yet, though. Tell me the day, the stop or the booking and I’ll change it.';
  if (landing === 'conflict') answer = 'Someone changed the plan while I was working on it. Ask me again and I’ll use the latest version.';

  await a.from('messages').insert({
    trip_id: trip.id,
    user_id: null,
    kind: 'ai',
    body: answer,
    payload: {
      basis: ['plan', 'general', 'mixed'].includes(out.basis) ? out.basis : 'general',
      asked: text.slice(0, 200),
      model,
      choices,
    },
    visible_to: body.private ? user.id : null,
  });
  if (landing === 'applied') {
    const { data: card } = await a
      .from('messages')
      .insert({
        trip_id: trip.id,
        user_id: user.id,
        kind: 'action',
        body: summary,
        payload: {
          v: 2,
          summary,
          changes: result!.changes,
          op_id: opId,
          status: 'applied',
          requested_by: user.id,
        },
      })
      .select('id')
      .single();
    if (card && opId) await a.from('trip_ops').update({ message_id: card.id }).eq('id', opId);
  } else if (landing === 'suggested') {
    await a.from('messages').insert({
      trip_id: trip.id,
      user_id: user.id,
      kind: 'proposal',
      body: summary,
      payload: {
        v: 2,
        summary,
        changes: result!.changes,
        ops: pin(ops.filter((o) => o.op !== 'change_place'), state),
        base: trip.updated_at,
        status: 'pending',
        requested_by: user.id,
        big: result!.big,
      },
    });
  }
  return json({
    ok: true,
    landing,
    replan: replanLanding === 'now' ? replan : null,
  });
}
