// Who has a trip open right now, and a word between their screens that nothing is stored of. Two screens of one trip can be
// open at once (the old one stays under the new one while the trip is planned again), and a line can only be joined once,
// so they share it.
import { supabase } from './supabase';

type Said = 'here' | 'answered';
type Ear = (what: Said) => void;
type Room = { ch: ReturnType<typeof supabase.channel>; ears: Set<Ear>; closing?: ReturnType<typeof setTimeout> };
const rooms = new Map<string, Room>();

export type Visit = { others: () => string[]; say: (what: 'answered') => void; leave: () => void };

export function enter(trip: string, me: string, ear: Ear): Visit {
  const key = `${trip}:${me}`;
  let room = rooms.get(key);
  if (room) {
    clearTimeout(room.closing);
    room.closing = undefined;
  } else {
    const ears = new Set<Ear>();
    const ch = supabase.channel(`here-${trip}`, { config: { presence: { key: me } } });
    ch.on('presence', { event: 'sync' }, () => ears.forEach((f) => f('here')))
      .on('broadcast', { event: 'answered' }, () => ears.forEach((f) => f('answered')))
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') ch.track({ at: Date.now() }).catch(() => {});
      });
    room = { ch, ears };
    rooms.set(key, room);
  }
  const r = room;
  r.ears.add(ear);
  return {
    others: () =>
      Object.keys(r.ch.presenceState())
        .filter((k) => k !== me)
        .sort(),
    say: (what) => {
      r.ch.send({ type: 'broadcast', event: what, payload: {} }).catch(() => {});
    },
    leave: () => {
      r.ears.delete(ear);
      if (r.ears.size || r.closing) return;
      // Going from one screen of the trip to another leaves and comes straight back.
      r.closing = setTimeout(() => {
        rooms.delete(key);
        supabase.removeChannel(r.ch);
      }, 1500);
    },
  };
}
