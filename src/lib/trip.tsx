import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { loadTripBundle } from './api';
import { useAuth } from './auth';
import { loadGo } from './go';
import { niceError, supabase } from './supabase';
import { isOffline, onConnection, onReturn, savedTrip, saveTrip } from './offline';
import { isOld } from './picks';
import { enter, type Visit } from './room';
import type { Booking, Expense, Member, Message, Settlement, Trip, TripPlan } from './types';

type Bundle = Awaited<ReturnType<typeof loadTripBundle>>;

type Rows = { bookings: Booking; expenses: Expense; settlements: Settlement };

type TripCtx = Bundle & {
  /** Booked for the place or city before the plan changed, and not cancelled yet. `bookings` leaves these out. */
  oldBookings: Booking[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  /** Counts up when somebody saved private answers; tellGroup says so to the others. */
  stir: number;
  tellGroup: () => void;
  /** When there's no signal: when the copy on this device was saved. */
  offlineAt: string | null;
  /** Shows a plan this person just saved at once, and keeps a late live update from an earlier save from undoing it. */
  showPlan: (plan: TripPlan) => void;
  /** Puts what this person just saved on screen at once; the live update and the next refresh bring the same rows. */
  put: <K extends keyof Rows>(what: K, row: Rows[K]) => void;
  /** Takes off what they just deleted. */
  drop: (what: keyof Rows, id: string) => void;
  /** A change to a booking, held for a moment against older news of it; null lets go of it again, when it couldn't be saved. */
  putBooking: (id: string, patch: Partial<Booking> | null) => void;
  /** Shows someone's new role at once; null takes them out of the list (their name stays on what they spent and wrote). */
  putMember: (userId: string, patch: Partial<Member> | null) => void;
  /** Shows a chat message at once, while it's on its way, and then the server's copy of it. */
  putMessage: (m: Message) => void;
  /** Takes it back when it couldn't be sent. False when it had reached the server after all, so it stays. */
  dropMessage: (id: string) => boolean;
  me: string;
  myRole: Member['role'] | null;
  canEdit: boolean;
  canPost: boolean;
  nameOf: (userId?: string | null) => string;
  realName: (userId?: string | null) => string;
  notJoined: Bundle['people'];
  isNotJoined: (userId: string) => boolean;
  /** Other people who have this trip open right now. */
  here: string[];
};

const Ctx = createContext<TripCtx | null>(null);

function upsertBy<T>(list: T[], row: T, key: (r: T) => string): T[] {
  const k = key(row);
  const i = list.findIndex((r) => key(r) === k);
  if (i === -1) return [...list, row];
  const next = list.slice();
  next[i] = { ...list[i], ...row };
  return next;
}

/** Oldest first, with your messages that are still on their way at the end. */
const inOrder = (a: Message, b: Message) => Number(!!a.pending) - Number(!!b.pending) || a.created_at.localeCompare(b.created_at);

export function TripProvider({ id, children }: { id: string; children: ReactNode }) {
  const { user } = useAuth();
  const [data, setData] = useState<Bundle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [offlineAt, setOfflineAt] = useState<string | null>(null);
  const alive = useRef(true);
  // The plan this person saved last, for a few seconds: live updates that arrive out of order can't replace it.
  const mine = useRef<{ json: string; until: number } | null>(null);
  const showPlan = useCallback((plan: TripPlan) => {
    mine.current = { json: JSON.stringify(plan), until: Date.now() + 5000 };
    setData((d) => (d?.trip ? { ...d, trip: { ...d.trip, plan } } : d));
  }, []);
  // Loading the trip takes a moment, and things happen meanwhile: friends write, someone books, this person saves
  // something. Every change is numbered along with the loads, and put back on top of any answer that was asked for before
  // it, so nothing that showed up disappears again.
  const count = useRef(0);
  const newest = useRef(0);
  const changes = useRef<{ n: number; at: number; make: (d: Bundle) => Bundle }[]>([]);
  const change = useCallback((make: (d: Bundle) => Bundle) => {
    const at = Date.now();
    changes.current = [...changes.current.filter((x) => at - x.at < 60_000), { n: ++count.current, at, make }];
    setData((d) => (d ? make(d) : d));
  }, []);
  const put = useCallback(
    <K extends keyof Rows>(what: K, row: Rows[K]) =>
      change((d) => {
        if (what === 'bookings') return { ...d, bookings: upsertBy(d.bookings, row as Booking, (x) => x.id).sort((a, b) => a.sort - b.sort) };
        if (what === 'expenses') return { ...d, expenses: upsertBy(d.expenses, row as Expense, (x) => x.id).sort((a, b) => b.created_at.localeCompare(a.created_at)) };
        return { ...d, settlements: upsertBy(d.settlements, row as Settlement, (x) => x.id).sort((a, b) => a.created_at.localeCompare(b.created_at)) };
      }),
    [change],
  );
  const drop = useCallback((what: keyof Rows, id: string) => change((d) => ({ ...d, [what]: (d[what] as { id: string }[]).filter((x) => x.id !== id) })), [change]);
  // Bookings this person just changed stay as they left them for a moment: tapping one bus and then another, the answer
  // to the first tap arrives after the second.
  const held = useRef(new Map<string, { patch: Partial<Booking>; until: number }>());
  const hold = (list: Booking[]) =>
    list.map((b) => {
      const h = held.current.get(b.id);
      return h && Date.now() < h.until ? { ...b, ...h.patch } : b;
    });
  const putBooking = useCallback((id: string, patch: Partial<Booking> | null) => {
    if (!patch) {
      held.current.delete(id);
      return;
    }
    const h = held.current.get(id);
    held.current.set(id, { patch: { ...(h && Date.now() < h.until ? h.patch : {}), ...patch }, until: Date.now() + 2500 });
    setData((d) => (d ? { ...d, bookings: hold(d.bookings) } : d));
  }, []);
  const putMember = useCallback(
    (uid: string, patch: Partial<Member> | null) =>
      change((d) => {
        if (patch) return { ...d, members: d.members.map((m) => (m.user_id === uid ? { ...m, ...patch } : m)) };
        const name = d.members.find((m) => m.user_id === uid)?.name ?? '';
        return { ...d, members: d.members.filter((m) => m.user_id !== uid), former: { ...d.former, [uid]: name } };
      }),
    [change],
  );
  // Messages this person just sent, until a load brings them back: first as written here, then as the server has them.
  const sent = useRef(new Map<string, Message>());
  const putMessage = useCallback((m: Message) => {
    sent.current.set(m.id, m);
    setData((d) => (d ? { ...d, messages: upsertBy(d.messages, { ...m, pending: m.pending }, (x) => x.id).sort(inOrder) } : d));
  }, []);
  const dropMessage = useCallback((mid: string) => {
    if (!sent.current.get(mid)?.pending) return false;
    sent.current.delete(mid);
    setData((d) => (d ? { ...d, messages: d.messages.filter((x) => x.id !== mid) } : d));
    return true;
  }, []);
  const keepMine = (t: Trip | null): Trip | null => {
    const m = mine.current;
    if (!t || !m || Date.now() > m.until || JSON.stringify(t.plan) === m.json) return t;
    return { ...t, plan: JSON.parse(m.json) as TripPlan };
  };

  /** A loaded trip, with anything this person did a moment ago kept as they left it. */
  const withMine = useCallback((b: Bundle): Bundle => {
    for (const m of b.messages) sent.current.delete(m.id);
    const going = [...sent.current.values()];
    return { ...b, trip: keepMine(b.trip), bookings: hold(b.bookings), messages: going.length ? [...b.messages, ...going].sort(inOrder) : b.messages };
  }, []);
  const load = useCallback(async () => {
    const n = ++count.current;
    const loaded = await loadTripBundle(id);
    // On a slow line answers can come out of order: an older one never replaces a newer one.
    if (!alive.current || n < newest.current) return;
    newest.current = n;
    const b = changes.current.filter((x) => x.n > n).reduce((d, x) => x.make(d), loaded);
    if (b.trip) saveTrip(id, b).catch(() => {});
    setOfflineAt(null);
    setData(withMine(b));
    setError(b.trip ? null : 'You’re not in this trip any more, or it was deleted. Ask a friend in it for the invite link to join again.');
  }, [id, withMine]);
  // Who said yes is asked for along with the trip, so its card is there when the page opens and doesn't push it down.
  const uid = user?.id ?? '';
  const go = useRef<Promise<unknown> | null>(null);
  const refresh = useCallback(async () => {
    go.current ??= loadGo(id, uid).catch(() => null);
    try {
      await load();
      await Promise.race([go.current, new Promise((r) => setTimeout(r, 900))]);
    } catch (e) {
      // No signal: show the copy saved on this device, if there is one.
      const saved = isOffline(e) ? await savedTrip<Bundle>(id) : null;
      if (!alive.current) return;
      if (saved) {
        setData(withMine(saved.data));
        setOfflineAt(saved.at);
        setError(null);
      } else setError(niceError(e));
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [id, load, uid, withMine]);
  // The live updates stop while the phone keeps the app in the background, or when the signal drops. This fetches what was
  // missed; if that fails, what's on screen stays and it tries twice more.
  const catchUp = useCallback(async () => {
    for (const wait of [0, 2000, 6000]) {
      if (wait) await new Promise((r) => setTimeout(r, wait));
      if (!alive.current) return;
      try {
        return await load();
      } catch {
        // The next try, or the next live update, will bring it.
      }
    }
  }, [load]);

  useEffect(() => {
    alive.current = true;
    // State is only set after the network call resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
    return () => {
      alive.current = false;
    };
  }, [refresh]);

  // Back online, or back in the app: fetch the latest.
  useEffect(() => onConnection((on) => on && refresh()), [refresh]);
  useEffect(() => onReturn(catchUp), [catchUp]);
  // "No signal" goes away by itself once there is one, even when the phone never said it was offline.
  const lost = !!offlineAt || (!!error && isOffline({ message: error }));
  useEffect(() => {
    if (!lost) return;
    const t = setInterval(refresh, 15_000);
    return () => clearInterval(t);
  }, [lost, refresh]);

  // Live updates for chat, bookings, money and members.
  useEffect(() => {
    if (!user) return;
    let joined = false;
    const filter = `trip_id=eq.${id}`;
    const ch = supabase
      .channel(`trip-${id}-${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter }, (p) => {
        if (p.eventType === 'DELETE') return change((d) => ({ ...d, messages: d.messages.filter((m) => m.id !== (p.old as Message).id) }));
        const m: Message = { ...(p.new as Message), pending: false };
        if (sent.current.has(m.id)) sent.current.set(m.id, m);
        change((d) => ({ ...d, messages: upsertBy(d.messages, m, (x) => x.id).sort(inOrder) }));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter }, (p) =>
        change((d) => {
          if (p.eventType === 'DELETE') return { ...d, bookings: d.bookings.filter((b) => b.id !== (p.old as Booking).id) };
          return { ...d, bookings: hold(upsertBy(d.bookings, p.new as Booking, (b) => b.id).sort((a, b) => a.sort - b.sort)) };
        }),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses', filter }, (p) =>
        change((d) => {
          if (p.eventType === 'DELETE') return { ...d, expenses: d.expenses.filter((x) => x.id !== (p.old as Expense).id) };
          return { ...d, expenses: upsertBy(d.expenses, p.new as Expense, (x) => x.id).sort((a, b) => b.created_at.localeCompare(a.created_at)) };
        }),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settlements', filter }, (p) =>
        change((d) => {
          if (p.eventType === 'DELETE') return { ...d, settlements: d.settlements.filter((x) => x.id !== (p.old as Settlement).id) };
          return { ...d, settlements: upsertBy(d.settlements, p.new as Settlement, (x) => x.id) };
        }),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trip_members', filter }, () => refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trip_people', filter }, () => refresh())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'trips', filter: `id=eq.${id}` }, (p) => change((d) => (d.trip ? { ...d, trip: keepMine({ ...d.trip, ...(p.new as Trip) }) } : d)))
      .subscribe((status) => {
        if (status !== 'SUBSCRIBED') return;
        // Connected again after the line dropped.
        if (joined) catchUp();
        joined = true;
      });
    return () => {
      supabase.removeChannel(ch);
    };
  }, [id, user, refresh, catchUp, change]);

  // Who else has the trip open right now, and word that someone saved private answers: those never show in the chat, so the
  // others' screens are told to look again. Only that something was answered goes out, never what.
  const [here, setHere] = useState<string[]>([]);
  const [stir, setStir] = useState(0);
  const visit = useRef<Visit | null>(null);
  const tellGroup = useCallback(() => visit.current?.say('answered'), []);
  useEffect(() => {
    if (!user) return;
    const look = () => {
      const ids = v.others();
      setHere((old) => (old.join() === ids.join() ? old : ids));
    };
    const v = enter(id, user.id, (what) => (what === 'answered' ? setStir((n) => n + 1) : look()));
    visit.current = v;
    look();
    return () => {
      visit.current = null;
      v.leave();
      setHere([]);
    };
  }, [id, user]);

  const value = useMemo<TripCtx>(() => {
    const b: Bundle = data ?? { trip: null, members: [], bookings: [], expenses: [], settlements: [], messages: [], former: {}, people: [] };
    const me = user?.id ?? '';
    const myRole = b.members.find((m) => m.user_id === me)?.role ?? null;
    const names = new Map(b.members.map((m) => [m.user_id, m.name]));
    // Someone added before joining shows by the name they were added with.
    const waiting = new Map(b.people.map((p) => [p.id, p.name]));
    const gone = (uid: string) => (b.former[uid] ? b.former[uid] : '');
    return {
      ...b,
      bookings: b.bookings.filter((x) => !isOld(x)),
      oldBookings: b.bookings.filter((x) => isOld(x) && !x.details.old?.cancelled),
      loading,
      error,
      refresh,
      offlineAt,
      showPlan,
      put,
      drop,
      putBooking,
      putMember,
      putMessage,
      dropMessage,
      me,
      myRole,
      canEdit: myRole === 'owner' || myRole === 'planner',
      canPost: !!myRole && myRole !== 'viewer',
      nameOf: (uid) => (!uid ? 'Trip AI' : uid === me ? 'You' : names.get(uid) || waiting.get(uid) || (gone(uid) ? `${gone(uid)} (left)` : names.has(uid) ? 'Guest' : 'Someone who left')),
      realName: (uid) => (uid ? names.get(uid) || waiting.get(uid) || gone(uid) || (names.has(uid) ? 'Guest' : 'Someone who left') : 'Trip AI'),
      /** People added before they joined and not yet claimed: they can be in splits but can't pay or mark paid. */
      notJoined: b.people.filter((p) => !p.claimed_by),
      isNotJoined: (uid: string) => b.people.some((p) => p.id === uid && !p.claimed_by),
      here: here.filter((uid) => names.has(uid)),
      stir,
      tellGroup,
    };
  }, [data, loading, error, refresh, offlineAt, showPlan, put, drop, putBooking, putMember, putMessage, dropMessage, user, here, stir, tellGroup]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTrip() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTrip must be used inside TripProvider');
  return v;
}
