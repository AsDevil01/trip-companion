// Who's in. One slip at the top of the plan: a ring for each yes the trip needs, the deadline, and below the tear what
// people answered in private, told only as "it fits" or "it doesn't".
import { router } from 'expo-router';
import { ReactNode, useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, View, ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { Button, Col, Row, Sheet, T, useToast } from '@/components/ui';
import { Shape, Stamp, Tear, ticketPath } from '@/components/Wallet';
import { track } from '@/lib/analytics';
import { firstName } from '@/lib/format';
import { byText, dayName, deadlines, decideGo, type Fit, fitStatus, type Go, goVersion, isAnswered, leftText, sayYes, timeName, useGo } from '@/lib/go';
import { haptic } from '@/lib/haptics';
import { motionTag } from '@/lib/motion';
import { setPendingFit } from '@/lib/pending';
import { useTrip } from '@/lib/trip';
import { useTheme } from '@/theme';

const pointer: ViewStyle = Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : {};
export const MARIGOLD = '#F6BC57';
const INK = '#0F1B2E';
const SUB = '#3A3524';

/** What the slip is printed on: marigold while it waits for people, paper once it's on. */
export type Slip = { bg: string; ink: string; sub: string; soft: string };
const WAITING: Slip = { bg: MARIGOLD, ink: INK, sub: SUB, soft: 'rgba(15, 27, 46, 0.09)' };

/** A ring for every yes that's needed: filled in with who said it, dashed while it's open. */
export function Rings({ names, need, slip, size = 42 }: { names: string[]; need: number; slip: Slip; size?: number }) {
  const all = Math.max(need, names.length);
  const shown = Math.min(all, 8);
  return (
    <View accessible accessibilityLabel={`${names.length} of ${need} have said yes${names.length ? `: ${names.join(', ')}` : ''}`} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
      {Array.from({ length: shown }).map((_, i) => {
        const name = names[i];
        return (
          <View
            key={i}
            {...(name ? motionTag({ check: '' }) : {})}
            style={[{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }, name ? { backgroundColor: slip.ink } : { borderWidth: 1.8, borderStyle: 'dashed', borderColor: slip.ink, opacity: 0.55 }]}>
            {name ? (
              <T v="bodyStrong" c={slip.bg} style={{ fontSize: size * 0.42, lineHeight: size * 0.54 }}>
                {name.charAt(0).toUpperCase()}
              </T>
            ) : null}
          </View>
        );
      })}
      {all > shown ? (
        <View style={{ height: size, justifyContent: 'center' }}>
          <T v="bodyStrong" c={slip.ink}>{`+${all - shown}`}</T>
        </View>
      ) : null}
    </View>
  );
}

/** A button printed on the slip. */
export function SlipButton({ label, icon, onPress, slip, quiet, busy }: { label: string; icon?: IconName; onPress: () => void; slip: Slip; quiet?: boolean; busy?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        { minHeight: 48, borderRadius: 10, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, flexGrow: 1, opacity: busy ? 0.6 : 1, transform: [{ translateY: pressed ? 1 : 0 }] },
        quiet ? { borderWidth: 1.6, borderColor: slip.ink } : { backgroundColor: slip.ink },
        pointer,
      ]}>
      {icon ? <Icon name={icon} size={18} color={quiet ? slip.ink : slip.bg} /> : null}
      <T v="bodyStrong" c={quiet ? slip.ink : slip.bg}>
        {label}
      </T>
    </Pressable>
  );
}

function Line({ icon, children, slip }: { icon: IconName; children: string; slip: Slip }) {
  return (
    <Row gap={9} center={false}>
      <View style={{ paddingTop: 1 }}>
        <Icon name={icon} size={18} color={slip.ink} strokeWidth={2.1} />
      </View>
      <T c={slip.ink} style={{ flex: 1, fontSize: 16, lineHeight: 21, fontFamily: 'Anek_500' }}>
        {children}
      </T>
    </Row>
  );
}

const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : (xs[0] ?? ''));

/** Whether the trip fits everyone, asked again whenever something that could change it does. */
export function useFit(tripId: string | undefined, on: boolean, key: string) {
  const [fit, setFit] = useState<Fit | null>(null);
  const load = useCallback(async () => {
    if (!tripId || !on) return;
    await fitStatus(tripId)
      .then(setFit)
      .catch(() => {});
  }, [tripId, on]);
  useEffect(() => {
    load();
  }, [load, key]);
  return { fit, reload: load };
}

/** What everyone's private answers come to, without a name or a number. */
export function FitLines({ fit, slip, nameOf, me }: { fit: Fit; slip: Slip; nameOf: (id: string) => string; me: string }) {
  if (!fit.ready) {
    const need = fit.need ?? 3;
    const others = fit.waiting.filter((x) => x !== me).map((x) => firstName(nameOf(x)));
    return (
      <Line icon="lock" slip={slip}>
        {fit.people < need
          ? `Once ${need === 2 ? 'both' : 'three'} of you have answered in private, this says whether the trip fits everyone. Sooner, and you could tell whose answer it was.`
          : `${fit.answered} of ${fit.people} have answered in private. ${need - fit.answered === 1 ? 'One more' : `${need - fit.answered} more`} and this says whether the trip fits everyone.${others.length && others.length <= 4 ? ` Still to come: ${list(others)}.` : ''}`}
      </Line>
    );
  }
  return (
    <Col gap={9}>
      {fit.budget === 'fits' ? <Line icon="check" slip={slip}>Fits everyone’s budget</Line> : fit.budget === 'open' ? <Line icon="check" slip={slip}>Nobody set a spending limit</Line> : fit.budget === 'over' ? <Line icon="alert" slip={slip}>Costs too much for at least one of you</Line> : null}
      {fit.dates === 'all' ? <Line icon="check" slip={slip}>The dates work for everyone</Line> : fit.dates === 'some' ? <Line icon="alert" slip={slip}>The dates don’t work for at least one of you</Line> : null}
      {fit.clash.length ? <Line icon="alert" slip={slip}>{`At least one of you won’t do ${list(fit.clash)}`}</Line> : null}
      {fit.budget == null && fit.dates == null && !fit.waiting.length ? <Line icon="check" slip={slip}>{fit.people === 2 ? 'Both of you have answered' : `All ${fit.people} of you have answered`}</Line> : null}
      {fit.waiting.length ? <Line icon="clock" slip={slip}>{`Not answered yet: ${list(fit.waiting.map((x) => (x === me ? 'you' : firstName(nameOf(x)))))}`}</Line> : null}
    </Col>
  );
}

/** The slip's shape: two halves with a tear between them, notched at the sides where they meet. */
export function SlipCard({ top, bottom, slip }: { top: ReactNode; bottom?: ReactNode; slip: Slip }) {
  const [cut, setCut] = useState(0);
  return (
    <Shape path={(w, h) => (bottom && cut ? ticketPath(w, h, cut, 12, 9) : ticketPath(w, h, h / 2, 12, 0))} fill={slip.bg}>
      <View onLayout={(e) => setCut(e.nativeEvent.layout.height)} style={{ padding: 17, paddingBottom: bottom ? 16 : 17, gap: 13 }}>
        {top}
      </View>
      {bottom ? (
        <>
          <Tear colour={`${slip.ink}88`} />
          <View style={{ padding: 17, paddingTop: 15, gap: 13 }}>{bottom}</View>
        </>
      ) : null}
    </Shape>
  );
}

/** The slip on the Plan tab. `each` is what the trip costs each now, `quiet` once the trip has begun. */
export function GoCard({ booked }: { booked: boolean }) {
  const { trip, members, messages, bookings, me, canEdit, canPost, realName, stir } = useTrip();
  const { dark, c } = useTheme();
  const toast = useToast();
  const { go, yes, mine, ready, reload } = useGo(trip?.id, me, goVersion(messages));
  const [busy, setBusy] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  // Changes that can change whether it fits: people, their yeses, anyone's answers, the plan, and what's picked.
  const key = [members.length, stir, yes.filter((y) => y.yes).length, JSON.stringify(mine), trip?.updated_at, bookings.map((b) => `${b.status}${b.amount ?? ''}${b.updated_at}`).join()].join('|');
  const { fit, reload: again } = useFit(trip?.id, members.length > 1 || !!go, key);
  // Their screen says so when someone answers; this is for when that word got lost on the way.
  const open = go?.state === 'asking' || (go?.state === 'on' && !!fit?.waiting.length);
  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') again();
    }, 60_000);
    return () => clearInterval(t);
  }, [open, again]);
  if (!trip || !ready) return null;

  const slip: Slip = go?.state === 'on' ? { bg: dark ? '#EFE2C6' : '#FFFFFF', ink: INK, sub: '#44526A', soft: 'rgba(15, 27, 46, 0.06)' } : WAITING;
  const said = yes.filter((y) => members.some((m) => m.user_id === y.user_id));
  const names = said.filter((y) => y.yes).sort((a, b) => a.at.localeCompare(b.at)).map((y) => firstName(realName(y.user_id)) || 'Guest');
  const cant = said.filter((y) => !y.yes).map((y) => (y.user_id === me ? 'You' : firstName(realName(y.user_id))));
  const myYes = said.find((y) => y.user_id === me)?.yes;
  const windows = go?.windows ?? [];
  const answered = isAnswered(mine, trip, windows);
  const left = go ? leftText(go.by, now) : null;
  const up = go?.state === 'asking' && !left;
  const by = go ? new Date(go.by) : null;
  const base = `/trip/${trip.id}`;

  const run = async (what: string, work: () => Promise<unknown>, done?: string) => {
    setBusy(what);
    try {
      await work();
      haptic.success();
      if (done) toast(done);
      await reload();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const answer = () => router.push(`${base}/answers` as never);
  const makeFit = () => {
    track('make_it_fit', { budget: fit?.budget, clash: fit?.clash.length });
    setPendingFit({ trip_id: trip.id, destination: trip.destination ?? undefined, start_city: trip.start_city ?? 'Bengaluru', start_date: trip.start_date ?? undefined, end_date: trip.end_date ?? undefined, travellers: trip.travellers });
    router.push('/planning' as never);
  };

  const private_ = !answered && canPost ? (
    <>
      <Line icon="lock" slip={slip}>{mine ? 'Your answers are missing something. Only you see them.' : 'Your turn: which dates work, the most you can spend, what you won’t do. Only you see your answers.'}</Line>
      <SlipButton label="Answer in private" slip={slip} onPress={answer} />
      {fit && fit.ready ? <FitLines fit={fit} slip={slip} nameOf={realName} me={me} /> : null}
    </>
  ) : fit ? (
    <>
      <FitLines fit={fit} slip={slip} nameOf={realName} me={me} />
      {canEdit && fit.ready && (fit.budget === 'over' || fit.clash.length) && !booked ? <SlipButton label="Make it fit everyone" icon="sparkles" slip={slip} onPress={makeFit} /> : null}
      {canEdit && fit.ready && fit.dates === 'some' && !booked ? (
        <SlipButton
          label="Ask which dates work"
          icon="calendar"
          slip={slip}
          quiet
          onPress={() => {
            track('date_poll_prompt_tapped');
            router.push(`${base}/chat?poll=dates-${Date.now()}` as never);
          }}
        />
      ) : null}
      <Pressable accessibilityRole="button" onPress={answer} style={[{ alignSelf: 'flex-start', paddingVertical: 4 }, pointer]}>
        <T v="label" c={slip.ink} style={{ fontSize: 14, textDecorationLine: 'underline' }}>
          Change my private answers
        </T>
      </Pressable>
    </>
  ) : null;

  // Nobody has been asked yet.
  if (!go || go.state === 'off') {
    if (!canEdit || booked) return private_ && members.length > 1 && !booked ? <SlipCard slip={slip} top={private_} /> : null;
    return (
      <SlipCard
        slip={slip}
        top={
          <>
            <T v="display" c={slip.ink} style={{ fontSize: 31, lineHeight: 33 }}>
              {go ? 'Called off for now' : 'Is everyone in?'}
            </T>
            <T c={slip.sub} style={{ fontSize: 16, lineHeight: 22 }}>
              {go ? 'Ask again when you have a new idea or a new date.' : 'Send one link. Friends say yes, then tell Trip AI in private which dates work and the most they can spend. You see whether it fits everyone, never who said what.'}
            </T>
            <SlipButton
              label={go ? 'Ask again' : 'Ask the group'}
              icon="whatsapp"
              slip={slip}
              onPress={() => {
                track('ask_group_tapped', { again: !!go });
                router.push(`${base}/invite` as never);
              }}
            />
          </>
        }
        bottom={members.length > 1 ? private_ : undefined}
      />
    );
  }

  const top =
    go.state === 'on' ? (
      <>
        <Row between center={false} gap={12}>
          <Col gap={2} style={{ flex: 1 }}>
            <T v="display" c={slip.ink} style={{ fontSize: 31, lineHeight: 33 }}>
              {`${names.length} of you are going`}
            </T>
            <T c={slip.sub} style={{ fontSize: 16, lineHeight: 21 }}>
              {cant.length ? `${list(cant)} can’t make it.` : trip.plan ? 'Book the ride and the stay while there are seats.' : 'Next: a place all of you can make and afford.'}
            </T>
          </Col>
          <View style={{ paddingTop: 4, paddingRight: 4 }}>
            <Stamp colour="#1B7550" word="IT’S ON" big />
          </View>
        </Row>
        <Rings names={names} need={names.length} slip={slip} size={36} />
        {canEdit && trip.plan && names.length !== trip.travellers && names.length > 1 && !booked ? (
          <SlipButton label={`Plan it for ${names.length} instead of ${trip.travellers}`} icon="users" slip={slip} quiet onPress={() => router.push(`${base}/chat?go=1&q=${encodeURIComponent(`Make it ${names.length} people`)}` as never)} />
        ) : null}
      </>
    ) : (
      <>
        <Row between center={false} gap={14}>
          <T v="display" c={slip.ink} style={{ flex: 1, fontSize: 31, lineHeight: 33 }}>
            {`${names.length} of ${go.need} said yes`}
          </T>
          <Col gap={0} style={{ alignItems: 'flex-end' }}>
            <T v="bodyStrong" c={slip.ink} style={{ fontSize: 16, lineHeight: 20 }}>
              {up ? 'Time’s up' : `By ${dayName(by!, new Date(now))}, ${timeName(by!)}`}
            </T>
            <T v="caption" c={slip.sub}>
              {up ? `It was ${byText(by!)}` : left}
            </T>
          </Col>
        </Row>
        <Rings names={names} need={go.need} slip={slip} />
        {cant.length ? (
          <T c={slip.sub} style={{ fontSize: 15, lineHeight: 20 }}>
            {`${list(cant)} can’t make it.`}
          </T>
        ) : null}
        {up && canEdit ? (
          <Row gap={9} wrap>
            <SlipButton label={`Go with ${names.length}`} slip={slip} busy={busy === 'anyway'} onPress={() => run('anyway', () => decideGo(trip.id, 'anyway'), 'It’s on')} />
            <SlipButton label="More time" slip={slip} quiet onPress={() => setMore(true)} />
          </Row>
        ) : myYes === undefined && canPost ? (
          <Row gap={9}>
            <SlipButton label="I’m in" slip={slip} busy={busy === 'yes'} onPress={() => run('yes', async () => { await sayYes(trip.id, true); if (!answered) answer(); })} />
            <SlipButton label="Can’t make it" slip={slip} quiet busy={busy === 'no'} onPress={() => run('no', () => sayYes(trip.id, false), 'The group knows')} />
          </Row>
        ) : myYes === false ? (
          <SlipButton label="Changed my mind, I’m in" slip={slip} quiet busy={busy === 'yes'} onPress={() => run('yes', () => sayYes(trip.id, true))} />
        ) : canEdit || names.length < go.need ? (
          <SlipButton
            label={canEdit ? 'Remind them on WhatsApp' : 'Share the link'}
            icon="whatsapp"
            slip={slip}
            quiet={!answered}
            onPress={() => {
              track('group_reminded');
              router.push(`${base}/invite` as never);
            }}
          />
        ) : null}
      </>
    );

  return (
    <>
      <SlipCard slip={slip} top={top} bottom={myYes === false ? undefined : private_} />
      <MoreTime visible={more} go={go} before={trip.start_date} onClose={() => setMore(false)} onDone={reload} c={c.textSecondary} />
    </>
  );
}

/** Time's up and not enough people yet: more time, or call it off. */
export function MoreTime({ visible, go, before, onClose, onDone, c }: { visible: boolean; go: Go; before: string | null; onClose: () => void; onDone: () => Promise<void>; c: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (id: string, work: () => Promise<unknown>, done: string) => {
    setBusy(id);
    try {
      await work();
      toast(done);
      await onDone();
      onClose();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Give it more time">
      <Col gap={9}>
        {deadlines(before).map((d) => (
          <Button key={d.label} label={`Until ${d.label === 'Tomorrow' || d.label === 'Today' ? `${d.label.toLowerCase()}, ${timeName(d.at)}` : byText(d.at)}`} kind="secondary" grow={false} loading={busy === d.label} disabled={!!busy} onPress={() => run(d.label, () => decideGo(go.trip_id, 'extend', d.at), 'Done. The group sees the new deadline.')} />
        ))}
        <T v="caption" c={c}>
          Everyone in the trip sees this in the chat.
        </T>
        <Button label="Call it off for now" kind="danger" grow={false} loading={busy === 'off'} disabled={!!busy} onPress={() => run('off', () => decideGo(go.trip_id, 'off'), 'Called off. You can ask again any time.')} />
      </Col>
    </Sheet>
  );
}

/** How many have to say yes, and by when. */
export function Terms({ need, onNeed, times, pick, onPick }: { need: number; onNeed: (n: number) => void; times: { at: Date; label: string }[]; pick: number; onPick: (i: number) => void }) {
  const turn = (icon: 'plus' | 'minus', label: string, to: number, off: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => onNeed(to)} disabled={off} style={({ pressed }) => [{ width: 42, height: 42, borderRadius: 21, backgroundColor: INK, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.3 : 1, transform: [{ translateY: pressed ? 1 : 0 }] }, pointer]}>
      <Icon name={icon} size={19} color={MARIGOLD} strokeWidth={2.4} />
    </Pressable>
  );
  return (
    <SlipCard
      slip={WAITING}
      top={
        <Row between gap={14}>
          <Col gap={2} style={{ flex: 1 }}>
            <T v="bodyStrong" c={INK} style={{ fontSize: 17, lineHeight: 22 }}>
              It’s on when this many say yes
            </T>
            <T v="caption" c={SUB}>
              You count as one of them.
            </T>
          </Col>
          <Row gap={13}>
            {turn('minus', 'Fewer have to say yes', need - 1, need <= 2)}
            <View accessible accessibilityLabel={`${need} have to say yes`}>
              <T v="display" c={INK} style={{ fontSize: 44, lineHeight: 48, minWidth: 34, textAlign: 'center' }}>
                {String(need)}
              </T>
            </View>
            {turn('plus', 'More have to say yes', need + 1, need >= 20)}
          </Row>
        </Row>
      }
      bottom={
        <Col gap={10}>
          <T v="bodyStrong" c={INK} style={{ fontSize: 17, lineHeight: 22 }}>
            {`By ${timeName(times[Math.min(pick, times.length - 1)].at)} on`}
          </T>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {times.map((d, i) => {
              const on = i === Math.min(pick, times.length - 1);
              return (
                <Pressable key={d.label} accessibilityRole="radio" aria-checked={on} accessibilityLabel={d.label} onPress={() => onPick(i)} style={[{ minHeight: 42, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 9, backgroundColor: on ? INK : WAITING.soft }, pointer]}>
                  <T v="bodyStrong" c={on ? MARIGOLD : INK}>
                    {d.label}
                  </T>
                </Pressable>
              );
            })}
          </View>
        </Col>
      }
    />
  );
}
