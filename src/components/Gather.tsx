// A trip before there is a place. The group says who's in and which weekends suit them; when enough have answered, Trip AI
// finds three trips everyone can make and afford, and the group votes.
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View, ViewStyle } from 'react-native';

import { GoCard, MARIGOLD, useFit } from '@/components/Go';
import { Icon } from '@/components/Icon';
import { PlaceStill } from '@/components/photo';
import { Button, Card, Chip, Col, Field, Notice, Row, SectionTitle, Sheet, T, useToast } from '@/components/ui';
import { track } from '@/lib/analytics';
import { dateChoices, daysIn } from '@/lib/dates';
import { votePoll } from '@/lib/extras';
import { compactRange, firstName, inr, range } from '@/lib/format';
import { askGroup, byText, deadlines, findTrips, type FitPick, goVersion, useGo, type Window, windowKey } from '@/lib/go';
import { setPendingFit } from '@/lib/pending';
import { placeAt } from '@/lib/places';
import { useTrip } from '@/lib/trip';
import type { Message } from '@/lib/types';
import { useTheme } from '@/theme';

const pointer: ViewStyle = typeof document !== 'undefined' ? ({ cursor: 'pointer' } as ViewStyle) : {};
type FitPoll = { type: 'fit'; picks: FitPick[]; votes: Record<string, number>; closed: boolean };
const NONE: Record<'dates' | 'budget' | 'wont', string> = {
  dates: 'None of these dates works for enough of you. Offer a few more and ask again.',
  budget: 'Nothing we know of fits everyone’s budget on those dates. A shorter weekend or other dates may do it.',
  wont: 'Everything within reach goes against something one of you won’t do. Other dates, or a day more, would open up more places.',
};

export function Gather() {
  const { trip, members, messages, me, canEdit, realName, refresh, stir } = useTrip();
  const { c } = useTheme();
  const toast = useToast();
  const { go, yes, mine, reload } = useGo(trip?.id, me, goVersion(messages));
  const { fit, reload: again } = useFit(trip?.id, !!go, [members.length, stir, yes.length, JSON.stringify(mine), JSON.stringify(go?.windows)].join('|'));
  const [busy, setBusy] = useState(false);
  const [wish, setWish] = useState('');
  const [none, setNone] = useState<'dates' | 'budget' | 'wont' | null>(null);
  const [offer, setOffer] = useState(false);
  const [own, setOwn] = useState(false);
  // The newest three ideas; an older set is closed when new ones are found.
  const poll = useMemo(() => [...messages].reverse().find((m) => m.kind === 'poll' && (m.payload as { type?: string } | null)?.type === 'fit'), [messages]);
  if (!trip) return null;
  const ideas = poll ? (poll.payload as unknown as FitPoll) : null;
  const windows = go?.windows ?? [];
  const free = new Map((fit?.windows ?? []).map((w) => [w.key, w.free]));
  const order = fit?.windows ? [...windows].sort((a, b) => (free.get(windowKey(b)) ?? 0) - (free.get(windowKey(a)) ?? 0) || a.start.localeCompare(b.start)) : windows;
  const of = fit?.answered ?? 0;
  const going = Math.max(2, yes.filter((y) => y.yes).length);

  const find = async () => {
    setBusy(true);
    setNone(null);
    try {
      const r = await findTrips(trip.id, placeAt(trip.start_city), wish.trim());
      if (!r.ok) setNone(r.reason ?? 'dates');
      else await refresh();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const plan = (p: { place: string; state?: string; start: string; end: string }) => {
    track('fit_picked', { place: p.place });
    setPendingFit({ trip_id: trip.id, destination: [p.place, p.state && p.state !== p.place ? p.state : null].filter(Boolean).join(', '), start_city: trip.start_city ?? 'Bengaluru', start_date: p.start, end_date: p.end, travellers: going, wishes: wish.trim() || undefined });
    router.push('/planning' as never);
  };

  return (
    <>
      <GoCard booked={false} />

      {ideas ? (
        <>
          <SectionTitle>Three trips that fit</SectionTitle>
          <T c="textSecondary" style={{ marginTop: -8, fontSize: 15, lineHeight: 21 }}>
            {`${ideas.picks.every((p) => p.free === p.of) ? 'Everyone can make these and afford them.' : 'Everyone can afford these, and most of you can make the dates.'} ${canEdit ? 'Vote, then plan the winner.' : 'Vote for the one you want.'}`}
          </T>
          {ideas.picks.map((p, i) => (
            <Idea key={`${p.place}${p.start}`} p={p} i={i} poll={poll!} me={me} nameOf={realName} onPlan={canEdit ? () => plan(p) : undefined} />
          ))}
        </>
      ) : null}

      {canEdit && go ? (
        <Card gap={12} style={{ padding: 18 }}>
          <T v="title" style={{ fontSize: 21, lineHeight: 26 }}>
            {ideas ? 'Not these? Look again' : 'Find a trip that fits everyone'}
          </T>
          {fit?.ready ? (
            <>
              <Field accessibilityLabel="What the group is in the mood for" value={wish} onChangeText={setWish} placeholder="In the mood for: beach, food, a trek" maxLength={100} returnKeyType="search" onSubmitEditing={find} />
              <Button label={busy ? 'Looking for trips that fit' : ideas ? 'Find three more' : 'Find trips that fit'} icon="sparkles" grow={false} loading={busy} onPress={find} />
            </>
          ) : (
            <T c="textSecondary" style={{ fontSize: 15, lineHeight: 21 }}>
              {(fit?.people ?? members.length) < 2
                ? 'Send the link first. Once your friends have answered, Trip AI looks for places all of you can make and afford.'
                : (fit?.need ?? 3) === 2
                  ? 'Trip AI looks once both of you have answered.'
                  : 'Trip AI looks once three of you have answered, so nobody can tell whose answer decided it.'}
            </T>
          )}
          {none ? (
            <Notice icon="info">{NONE[none]}</Notice>
          ) : null}
          <Pressable accessibilityRole="button" onPress={() => setOwn(true)} style={[{ alignSelf: 'flex-start', paddingVertical: 4 }, pointer]}>
            <T v="label" c="link" style={{ fontSize: 15 }}>
              We already have a place in mind
            </T>
          </Pressable>
        </Card>
      ) : null}

      {windows.length ? (
        <>
          <SectionTitle>Dates on offer</SectionTitle>
          <Card gap={0} style={{ paddingVertical: 6 }}>
            {order.map((w, i) => {
              const n = free.get(windowKey(w)) ?? 0;
              return (
                <View key={windowKey(w)} style={{ paddingVertical: 11, gap: 7, borderTopWidth: i ? 1 : 0, borderColor: c.hairline }}>
                  <Row between gap={10}>
                    <Col gap={0} style={{ flex: 1 }}>
                      <T v="bodyStrong" style={{ fontSize: 16, lineHeight: 21 }}>
                        {range(w.start, w.end)}
                      </T>
                      <T v="caption" c="textSecondary">
                        {[w.label ? `${w.label} weekend` : null, `${daysIn(w.start, w.end)} days`].filter(Boolean).join(', ')}
                      </T>
                    </Col>
                    {fit?.windows ? (
                      <T v="bodyStrong" c={n === of && of ? 'success' : 'text'}>
                        {n === of && of ? 'Works for all' : `${n} of ${of}`}
                      </T>
                    ) : null}
                  </Row>
                  {fit?.windows && of ? (
                    <View accessible={false} style={{ flexDirection: 'row', gap: 3 }}>
                      {Array.from({ length: of }).map((_, k) => (
                        <View key={k} style={{ flex: 1, height: 7, borderRadius: 2, backgroundColor: k < n ? (n === of ? c.success : c.sun) : c.sunken }} />
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </Card>
          <T v="caption" c="textSecondary" style={{ marginTop: -6 }}>
            {fit?.windows ? 'Counted from everyone who answered. Who ticked what stays private.' : 'You’ll see which suits most of you once enough people have answered.'}
          </T>
          {canEdit && go?.state === 'asking' ? <Button label="Change the dates on offer" kind="secondary" icon="calendar" grow={false} onPress={() => setOffer(true)} /> : null}
        </>
      ) : null}

      {offer && go ? (
        <Offer
          windows={windows}
          onClose={() => setOffer(false)}
          onSave={async (list) => {
            // Too close to the deadline to answer new dates: it moves on.
            const late = Date.parse(go.by) - Date.now() < 3600_000;
            await askGroup(trip.id, go.need, late ? deadlines(null)[1].at : new Date(go.by), list);
            setNone(null);
            await Promise.all([reload(), again()]);
            toast(late ? `Dates changed, and the deadline is now ${byText(deadlines(null)[1].at)}` : 'Dates changed. The group sees it in the chat.');
          }}
        />
      ) : null}
      {own ? <OwnPlace windows={order} onClose={() => setOwn(false)} onPlan={plan} /> : null}
    </>
  );
}

/** One of the three: what it looks like, when, about what it costs each, and who wants it. */
function Idea({ p, i, poll, me, nameOf, onPlan }: { p: FitPick; i: number; poll: Message; me: string; nameOf: (id: string) => string; onPlan?: () => void }) {
  const { c } = useTheme();
  const toast = useToast();
  const said = (poll.payload as unknown as FitPoll).votes ?? {};
  // Your vote shows at once; the live update brings the same.
  const [mine, setMine] = useState<{ at: string; to: number | null } | null>(null);
  const kept = mine && mine.at === JSON.stringify(said) ? mine.to : (said[me] ?? null);
  const on = kept === i;
  const others = Object.entries(said).filter(([id, v]) => v === i && id !== me).map(([id]) => firstName(nameOf(id)));
  const names = [...(on ? ['You'] : []), ...others];
  const vote = async () => {
    const to = on ? null : i;
    setMine({ at: JSON.stringify(said), to });
    try {
      await votePoll(poll.id, to);
      track('fit_voted', { place: p.place });
    } catch (e) {
      setMine(null);
      toast((e as Error).message);
    }
  };
  return (
    <View style={{ borderRadius: 13, overflow: 'hidden', backgroundColor: c.card, boxShadow: c.cardShadow } as ViewStyle}>
      <View style={{ height: 176 }}>
        <PlaceStill place={p.place} theme={p.theme} />
        {p.free === p.of ? null : (
          <View style={{ position: 'absolute', left: 12, top: 12, backgroundColor: MARIGOLD, borderRadius: 6, paddingHorizontal: 9, paddingVertical: 4 }}>
            <T v="label" c="#0F1B2E">{`${p.free} of ${p.of} can make it`}</T>
          </View>
        )}
      </View>
      <View style={{ padding: 17, gap: 11 }}>
        <Row between center={false} gap={12}>
          <T v="display" style={{ flex: 1, fontSize: 29, lineHeight: 31 }}>
            {p.place}
          </T>
          <Col gap={0} style={{ alignItems: 'flex-end' }}>
            <T v="display" style={{ fontSize: 25, lineHeight: 28 }}>
              {inr(p.cost)}
            </T>
            <T v="caption" c="textSecondary">
              about, each
            </T>
          </Col>
        </Row>
        <T style={{ fontSize: 16, lineHeight: 22 }}>{p.why}</T>
        <T c="textSecondary" style={{ fontSize: 15, lineHeight: 20 }}>
          {`${range(p.start, p.end)}${p.label ? `, ${p.label} weekend` : ''}. ${p.ride}.`}
        </T>
        <Row gap={9} wrap>
          <Button label={on ? 'Your vote' : 'Vote for this'} icon={on ? 'check' : undefined} kind="secondary" onPress={vote} />
          {onPlan ? <Button label="Plan this one" onPress={onPlan} /> : null}
        </Row>
        {names.length ? (
          <T v="caption" c="textSecondary">
            {`${names.length} ${names.length === 1 ? 'vote' : 'votes'}: ${names.join(', ')}`}
          </T>
        ) : null}
      </View>
    </View>
  );
}

/** Which weekends the group can tick. */
export function Dates({ picked, onChange }: { picked: string[]; onChange: (k: string[]) => void }) {
  const { c } = useTheme();
  const [all] = useState(() => dateChoices(null, null, undefined, 10));
  return (
    <Col gap={0}>
      {all.map((w, i) => {
        const k = windowKey(w);
        const on = picked.includes(k);
        return (
          <Pressable key={k} accessibilityRole="checkbox" aria-checked={on} accessibilityLabel={`${w.label}${w.note ? `, ${w.note}` : ''}`} onPress={() => onChange(on ? picked.filter((x) => x !== k) : [...picked, k])} style={[{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderColor: c.hairline }, pointer]}>
            <View style={{ width: 24, height: 24, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.action : 'transparent', borderWidth: on ? 0 : 1.6, borderColor: c.borderStrong }}>{on ? <Icon name="check" size={15} color={c.onAction} strokeWidth={2.6} /> : null}</View>
            <Col gap={0} style={{ flex: 1 }}>
              <T v="bodyStrong">{range(w.start, w.end)}</T>
              {w.note ? (
                <T v="caption" c="sunText">
                  {w.note}
                </T>
              ) : null}
            </Col>
          </Pressable>
        );
      })}
    </Col>
  );
}

/** Back from the ticked keys to ranges, with the holiday's name on the long ones. */
export const toWindows = (keys: string[]): Window[] =>
  dateChoices(null, null, undefined, 10)
    .filter((w) => keys.includes(windowKey(w)))
    .map((w) => ({ start: w.start, end: w.end, ...(w.note ? { label: w.note.replace(/ long weekend$/, '') } : {}) }));

function Offer({ windows, onClose, onSave }: { windows: Window[]; onClose: () => void; onSave: (w: Window[]) => Promise<void> }) {
  const toast = useToast();
  const [picked, setPicked] = useState(() => windows.map(windowKey));
  const [busy, setBusy] = useState(false);
  return (
    <Sheet visible onClose={onClose} title="Dates on offer">
      <T v="caption" c="textSecondary">
        Everyone ticks the ones they can make. People who answered already may need to look again.
      </T>
      <Dates picked={picked} onChange={setPicked} />
      <Button
        label={`Offer ${picked.length === 1 ? 'this one' : `these ${picked.length}`}`}
        grow={false}
        disabled={!picked.length}
        loading={busy}
        onPress={async () => {
          setBusy(true);
          try {
            // A range from before that has no box here any more stays on offer.
            const known = toWindows(picked);
            const kept = windows.filter((w) => picked.includes(windowKey(w)) && !known.some((k) => windowKey(k) === windowKey(w)));
            await onSave([...known, ...kept].sort((a, b) => a.start.localeCompare(b.start)));
            onClose();
          } catch (e) {
            toast((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
    </Sheet>
  );
}

function OwnPlace({ windows, onClose, onPlan }: { windows: Window[]; onClose: () => void; onPlan: (p: { place: string; start: string; end: string }) => void }) {
  const [place, setPlace] = useState('');
  const [i, setI] = useState(0);
  const w = windows[i];
  return (
    <Sheet visible onClose={onClose} title="Where to?">
      <Field label="Place" value={place} onChangeText={setPlace} placeholder="Gokarna" maxLength={60} autoFocus />
      {windows.length ? (
        <Col gap={8}>
          <T v="caption" c="textSecondary">
            When
          </T>
          <Row gap={6} wrap>
            {windows.slice(0, 8).map((x, k) => (
              <Chip key={windowKey(x)} label={compactRange(x.start, x.end)} selected={k === i} onPress={() => setI(k)} />
            ))}
          </Row>
        </Col>
      ) : null}
      <Button
        label="Plan it"
        grow={false}
        disabled={!place.trim() || !w}
        onPress={() => {
          onClose();
          onPlan({ place: place.trim(), start: w.start, end: w.end });
        }}
      />
      <T v="caption" c="textSecondary">
        The plan is made to fit what everyone answered in private.
      </T>
    </Sheet>
  );
}
