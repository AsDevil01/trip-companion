import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { loadTripBundle } from './api';
import { useAuth } from './auth';
import { niceError, supabase } from './supabase';
import { isOffline, onConnection, savedTrip, saveTrip } from './offline';
import { isOld } from './picks';
import type { Booking, Expense, Member, Message, Settlement, Trip, TripPlan } from './types';

type Bundle = Awaited<ReturnType<typeof loadTripBundle>>;

type TripCtx = Bundle & {
  /** Booked for the place or city before the plan changed, and not cancelled yet. `bookings` leaves these out. */
  oldBookings: Booking[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  /** When there's no signal: when the copy on this device was saved. */
  offlineAt: string | null;
  /** Shows a plan this person just saved at once, and keeps a late live update from an earlier save from undoing it. */
  showPlan: (plan: TripPlan) => void;
  /** Puts what this person just saved on screen at once; the live update and the next refresh bring the same rows. */
  putExpense: (e: Expense) => void;
  /** null lets go of it again, when it couldn't be saved. */
  putBooking: (id: string, patch: Partial<Booking> | null) => void;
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
  const putExpense = useCallback((e: Expense) => {
    setData((d) => (d ? { ...d, expenses: upsertBy(d.expenses, e, (x) => x.id).sort((a, b) => b.created_at.localeCompare(a.created_at)) } : d));
  }, []);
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
  const keepMine = (t: Trip | null): Trip | null => {
    const m = mine.current;
    if (!t || !m || Date.now() > m.until || JSON.stringify(t.plan) === m.json) return t;
    return { ...t, plan: JSON.parse(m.json) as TripPlan };
  };

  const refresh = useCallback(async () => {
    try {
      const b = await loadTripBundle(id);
      if (b.trip) saveTrip(id, b).catch(() => {});
      if (alive.current) {
        setOfflineAt(null);
        setData({ ...b, trip: keepMine(b.trip), bookings: hold(b.bookings) });
        setError(b.trip ? null : 'You’re not in this trip any more, or it was deleted. Ask a friend in it for the invite link to join again.');
      }
    } catch (e) {
      // No signal: show the copy saved on this device, if there is one.
      const saved = isOffline(e) ? await savedTrip<Bundle>(id) : null;
      if (!alive.current) return;
      if (saved) {
        setData(saved.data);
        setOfflineAt(saved.at);
        setError(null);
      } else setError(niceError(e));
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    alive.current = true;
    // State is only set after the network call resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
    return () => {
      alive.current = false;
    };
  }, [refresh]);

  // Back online: fetch the latest.
  useEffect(() => onConnection((on) => on && refresh()), [refresh]);

  // Live updates for chat, bookings, money and members.
  useEffect(() => {
    if (!user) return;
    const filter = `trip_id=eq.${id}`;
    const ch = supabase
      .channel(`trip-${id}-${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter }, (p) => {
        setData((d) => {
          if (!d) return d;
          if (p.eventType === 'DELETE') return { ...d, messages: d.messages.filter((m) => m.id !== (p.old as Message).id) };
          return { ...d, messages: upsertBy(d.messages, p.new as Message, (m) => m.id).sort((a, b) => a.created_at.localeCompare(b.created_at)) };
        });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter }, (p) => {
        setData((d) => {
          if (!d) return d;
          if (p.eventType === 'DELETE') return { ...d, bookings: d.bookings.filter((b) => b.id !== (p.old as Booking).id) };
          return { ...d, bookings: hold(upsertBy(d.bookings, p.new as Booking, (b) => b.id).sort((a, b) => a.sort - b.sort)) };
        });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses', filter }, (p) => {
        setData((d) => {
          if (!d) return d;
          if (p.eventType === 'DELETE') return { ...d, expenses: d.expenses.filter((x) => x.id !== (p.old as Expense).id) };
          return { ...d, expenses: upsertBy(d.expenses, p.new as Expense, (x) => x.id).sort((a, b) => b.created_at.localeCompare(a.created_at)) };
        });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settlements', filter }, (p) => {
        setData((d) => {
          if (!d) return d;
          if (p.eventType === 'DELETE') return { ...d, settlements: d.settlements.filter((x) => x.id !== (p.old as Settlement).id) };
          return { ...d, settlements: upsertBy(d.settlements, p.new as Settlement, (x) => x.id) };
        });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trip_members', filter }, () => refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trip_people', filter }, () => refresh())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'trips', filter: `id=eq.${id}` }, (p) => {
        setData((d) => (d ? { ...d, trip: keepMine({ ...(d.trip as Trip), ...(p.new as Trip) }) } : d));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [id, user, refresh]);

  // Who else has the trip open right now (Supabase presence; nothing is stored).
  const [here, setHere] = useState<string[]>([]);
  useEffect(() => {
    if (!user) return;
    const ch = supabase.channel(`here-${id}`, { config: { presence: { key: user.id } } });
    ch.on('presence', { event: 'sync' }, () => {
      const ids = Object.keys(ch.presenceState()).filter((k) => k !== user.id);
      setHere((old) => (old.join() === ids.sort().join() ? old : ids.sort()));
    }).subscribe((status) => {
      if (status === 'SUBSCRIBED') ch.track({ at: Date.now() }).catch(() => {});
    });
    return () => {
      supabase.removeChannel(ch);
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
      putExpense,
      putBooking,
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
    };
  }, [data, loading, error, refresh, offlineAt, showPlan, putExpense, putBooking, user, here]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTrip() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTrip must be used inside TripProvider');
  return v;
}
