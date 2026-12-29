import { router, useLocalSearchParams } from 'expo-router';
import { ReactNode, useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Envelope } from '@/components/Envelope';
import { EMPTY_PREFS, PrefsForm, prefsReady } from '@/components/Group';
import { Icon } from '@/components/Icon';
import { Slider } from '@/components/Slider';
import { Still } from '@/components/Still';
import { SkyButton, useSky } from '@/components/TripHead';
import { Unseen } from '@/components/Unseen';
import { Button, Card, Col, Field, Lamps, Loading, Row, T, useToast } from '@/components/ui';
import { claimTripPerson } from '@/lib/api';
import { track } from '@/lib/analytics';
import { useChrome } from '@/lib/chrome';
import { daysIn, rangeLabel } from '@/lib/dates';
import { firstName, inr, range } from '@/lib/format';
import { type Answers, EMPTY_ANSWERS, goVersion, saveAnswers, SPENDS, useGo, type Window, windowKey, WONT, type Wont } from '@/lib/go';
import { loadPrefs, type Prefs, savePrefs } from '@/lib/group';
import { haptic } from '@/lib/haptics';
import { motionTag } from '@/lib/motion';
import { perPerson } from '@/lib/picks';
import { useTrip } from '@/lib/trip';
import { whereIs } from '@/lib/world/where';

const web = Platform.OS === 'web';
const pointer: ViewStyle = web ? ({ cursor: 'pointer' } as ViewStyle) : {};
const AMBER = '#F6BC57';
const INK = '#0F1B2E';
type Step = 'who' | 'dates' | 'money' | 'wont' | 'tastes';

/** Your answers, in private: one question at a time, then sealed. Only the last one, what you like, is for the group. */
export default function AnswersPage() {
  const { trip, members, messages, bookings, me, realName, notJoined, loading, tellGroup } = useTrip();
  const { new: joined } = useLocalSearchParams<{ new?: string }>();
  const { go, mine, ready, reload } = useGo(trip?.id, me, goVersion(messages));
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [draft, setDraft] = useState<Answers | null>(null);
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [isMe, setIsMe] = useState<string | null>(null);
  // The names the planner had added, as they were when this opened: picking yours takes it off the list.
  const [names] = useState(() => notJoined);
  const [at, setAt] = useState(0);
  const [way, setWay] = useState<'next' | 'back'>('next');
  const [sealed, setSealed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!trip?.id) return;
    loadPrefs(trip.id)
      .then((all) => {
        const p = all.find((x) => x.user_id === me);
        setPrefs((old) => old ?? (p ? { food: p.food, pace: p.pace, rhythm: p.rhythm } : EMPTY_PREFS));
      })
      .catch(() => setPrefs((old) => old ?? EMPTY_PREFS));
  }, [trip?.id, me]);

  const where = trip?.destination ?? '';
  const w = useMemo(() => whereIs(where || trip?.title || 'Trip', trip?.theme, trip?.title), [where, trip?.theme, trip?.title]);
  const { ground, top } = useSky(w.at);
  useChrome(top);

  if (!trip || loading || !ready || !prefs) return <Loading label="Opening your questions…" />;
  const a = draft ?? mine ?? EMPTY_ANSWERS;
  const set = (patch: Partial<Answers>) => setDraft({ ...a, ...patch });
  const windows = go?.windows ?? [];
  const planned = !!(trip.start_date && trip.end_date);
  // A trip for two: whatever doesn't fit has to be the other one's answer, so say so before they give theirs.
  const pair = Math.max(trip.travellers, members.length) <= 2;
  const steps: Step[] = [...(joined === '1' && names.length ? ['who' as const] : []), ...(planned || windows.length ? ['dates' as const] : []), 'money', 'wont', 'tastes'];
  const step = steps[Math.min(at, steps.length - 1)];
  const host = members.find((m) => m.role === 'owner');
  const hostName = host && host.user_id !== me ? firstName(realName(host.user_id)) : '';
  const each = perPerson(trip, bookings)?.total ?? 0;
  const key = planned ? `${trip.start_date}/${trip.end_date}` : null;
  // Someone new, while the group is voting on dates: the vote comes next.
  const vote = joined === '1' && messages.some((m) => m.kind === 'poll' && (m.payload as { type?: string; closed?: boolean; votes?: Record<string, unknown> } | null)?.type === 'dates' && !(m.payload as { closed?: boolean }).closed && !(m.payload as { votes?: Record<string, unknown> }).votes?.[me]);
  const leave = () => router.replace((vote ? `/trip/${trip.id}/chat` : `/trip/${trip.id}`) as never);
  const back = () => {
    if (!at || sealed) return router.canGoBack() && joined !== '1' ? router.back() : leave();
    setWay('back');
    setAt(at - 1);
  };

  const okNow = step === 'dates' ? (planned ? a.dates_for === key && a.dates_ok != null : a.free.length > 0 || a.dates_ok === false) : step === 'money' ? a.no_limit || a.max_budget != null : true;
  const next = async () => {
    setBusy(true);
    try {
      if (step === 'who') {
        if (isMe) await claimTripPerson(isMe);
      } else if (step !== 'tastes') {
        await saveAnswers(trip.id, a);
        tellGroup();
      } else if (prefsReady(prefs)) {
        await savePrefs(trip.id, prefs);
        track('prefs_saved', { from: 'answers' });
      }
      haptic.select();
      if (at < steps.length - 1) {
        setWay('next');
        setAt(at + 1);
      } else {
        await reload();
        setSealed(true);
        track('answers_sealed', { new: joined === '1' });
      }
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const title: Record<Step, string> = {
    who: 'Which one is you?',
    dates: planned ? `Free ${rangeLabel(trip.start_date!, trip.end_date!)}?` : 'Which of these can you make?',
    money: 'What’s the most you can spend?',
    wont: 'Anything you won’t do?',
    tastes: 'And what do you like?',
  };
  const line: Record<Step, string> = {
    who: 'The planner added these names to split costs with before you joined.',
    dates: planned ? `${where ? w.say : trip.title}, ${daysIn(trip.start_date!, trip.end_date!)} days.` : 'Tick every one that works. The more you tick, the easier it gets.',
    money: `For the whole trip: travel, stay, food, everything.${each ? ` The plan is about ${inr(each)} each right now.` : ''}`,
    wont: 'Tap any that apply, or none.',
    tastes: 'The group sees this one, and Trip AI uses it when it changes the plan.',
  };

  if (sealed)
    return (
      <Page ground={ground} scene={{ id: w.id, at: w.at }} insets={insets} onBack={leave}>
        <View style={{ flexGrow: 1, justifyContent: 'center', gap: 24, paddingBottom: 20 }}>
          <Envelope rows={a.wont.length ? 4 : 3} />
          <Col gap={7}>
            <T v="display" c="#FFFFFF" style={{ fontSize: 38, lineHeight: 39, textAlign: 'center' }}>
              Sealed
            </T>
            <T c="#D5DEEE" style={{ fontSize: 17, lineHeight: 23, textAlign: 'center' }}>
              {`Nobody in the trip can see your answers${hostName ? `, not even ${hostName}` : ''}. They only see whether it fits everyone.`}
            </T>
            {pair ? (
              <T c="#A9B7D2" style={{ fontSize: 15, lineHeight: 20, textAlign: 'center' }}>
                With just two of you, each can guess the other’s answer.
              </T>
            ) : null}
          </Col>
        </View>
        <Button label={vote ? 'Vote on the dates' : 'Open the trip'} kind="amber" grow={false} onPress={leave} />
        <T v="caption" c="#A9B7D2" center>
          You can change your answers any time, on the Plan tab.
        </T>
      </Page>
    );

  return (
    <Page ground={ground} scene={{ id: w.id, at: w.at }} insets={insets} onBack={back} head={<Lamps done={at + 1} total={steps.length} style={{ width: steps.length * 26, height: 18 }} />}>
      <View key={step} {...motionTag({ turn: way })} style={{ flexGrow: 1, gap: 20 }}>
        <Col gap={7}>
          <T v="display" c="#FFFFFF" style={{ fontSize: title[step].length > 26 ? 32 : 37, lineHeight: title[step].length > 26 ? 34 : 38 }}>
            {title[step]}
          </T>
          <T c="#D5DEEE" style={{ fontSize: 16, lineHeight: 22 }}>
            {line[step]}
          </T>
        </Col>

        {step === 'who' ? (
          <Col gap={9}>
            {names.map((x) => (
              <Pick key={x.id} label={x.name} on={isMe === x.id} onPress={() => setIsMe(isMe === x.id ? null : x.id)} />
            ))}
          </Col>
        ) : null}

        {step === 'dates' && planned ? (
          <View accessibilityRole="radiogroup" style={{ gap: 9 }}>
            <Pick one label="Yes, I’m free" on={a.dates_for === key && a.dates_ok === true} onPress={() => set({ dates_ok: true, dates_for: key })} />
            <Pick one label="No, not those days" on={a.dates_for === key && a.dates_ok === false} onPress={() => set({ dates_ok: false, dates_for: key })} />
          </View>
        ) : null}
        {step === 'dates' && !planned ? <Weekends windows={windows} a={a} set={set} /> : null}

        {step === 'money' ? <Money a={a} set={set} /> : null}

        {step === 'wont' ? (
          <Col gap={18}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
              {WONT.map((x) => {
                const on = a.wont.includes(x.value);
                return (
                  <Pressable
                    key={x.value}
                    accessibilityRole="checkbox"
                    aria-checked={on}
                    accessibilityLabel={x.label}
                    onPress={() => {
                      haptic.select();
                      set({ wont: on ? a.wont.filter((v: Wont) => v !== x.value) : [...a.wont, x.value] });
                    }}
                    style={[{ minHeight: 46, paddingHorizontal: 15, borderRadius: 9, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: on ? AMBER : 'rgba(255, 255, 255, 0.1)' }, pointer]}>
                    {on ? <Icon name="x" size={16} color={INK} strokeWidth={2.4} /> : null}
                    <T v="bodyStrong" c={on ? INK : '#FFFFFF'}>
                      {x.label}
                    </T>
                  </Pressable>
                );
              })}
            </View>
            <Col gap={6}>
              <T v="label" c="#D5DEEE" style={{ fontSize: 14 }}>
                Something else? Say it in your words
              </T>
              <Field accessibilityLabel="Something else you can’t or won’t do" value={a.note ?? ''} onChangeText={(note) => set({ note: note || null })} placeholder="Bad knee, so no long walks" maxLength={160} />
            </Col>
          </Col>
        ) : null}

        {step === 'tastes' ? (
          <Card style={{ padding: 18 }}>
            <PrefsForm value={prefs} onChange={setPrefs} />
          </Card>
        ) : null}
      </View>

      <Col gap={12}>
        {step === 'dates' || step === 'money' || step === 'wont' ? (
          <Row gap={9} center={false}>
            <View style={{ paddingTop: 1 }}>
              <Icon name="lock" size={17} color={AMBER} strokeWidth={2.1} />
            </View>
            <T c="#D5DEEE" style={{ flex: 1, fontSize: 15, lineHeight: 20 }}>
              {step === 'wont' ? 'Nobody in the trip sees this. Trip AI reads it without your name, and Google, whose free AI it runs on, may keep it.' : pair ? 'They only see whether it fits you both. With just two of you, each can guess the other’s answer.' : `Nobody in the trip sees this${hostName ? `, not even ${hostName}` : ''}. They only see whether it fits everyone.`}
            </T>
          </Row>
        ) : null}
        <Button label={step === 'tastes' ? (prefsReady(prefs) ? 'Save and seal' : 'Skip and seal') : step === 'who' && !isMe ? 'None of these' : step === 'wont' && !a.wont.length && !a.note ? 'Nothing, I’m easy' : 'Next'} kind="amber" grow={false} disabled={!okNow} loading={busy} onPress={next} />
      </Col>
    </Page>
  );
}

/** Each question on the ground the place's photo stands on, with the place itself at the foot, dimmed. */
function Page({ ground, scene, insets, onBack, head, children }: { ground: string; scene: { id: string; at: [number, number] }; insets: { top: number; bottom: number }; onBack: () => void; head?: ReactNode; children: ReactNode }) {
  return (
    <Unseen>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: ground }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {web ? (
          <View pointerEvents="none" accessible={false} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '52%', opacity: 0.42, maskImage: 'linear-gradient(180deg, transparent 0%, #000 55%, rgba(0, 0, 0, 0.5) 100%)' } as ViewStyle}>
            <Still id={scene.id} at={scene.at} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
          </View>
        ) : null}
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexGrow: 1, width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 20, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 20, gap: 22 }}>
            <Row between>
              <SkyButton icon="arrow-left" label="Back" onPress={onBack} />
              {head}
              <View style={{ width: 38 }} />
            </Row>
            {children}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Unseen>
  );
}

/** A big answer to tap. `one` when only one of them can be it. */
function Pick({ label, sub, on, onPress, one }: { label: string; sub?: string; on: boolean; onPress: () => void; one?: boolean }) {
  return (
    <Pressable
      accessibilityRole={one ? 'radio' : 'checkbox'}
      aria-checked={on}
      accessibilityLabel={sub ? `${label}, ${sub}` : label}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={({ pressed }) => [{ minHeight: 60, borderRadius: 11, paddingHorizontal: 17, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 13, backgroundColor: on ? AMBER : 'rgba(255, 255, 255, 0.1)', transform: [{ translateY: pressed ? 1 : 0 }] }, pointer]}>
      <View style={{ flex: 1, gap: 1 }}>
        <T v="bodyStrong" c={on ? INK : '#FFFFFF'} style={{ fontSize: 18, lineHeight: 23 }}>
          {label}
        </T>
        {sub ? (
          <T c={on ? '#3A3524' : '#C3CEE2'} style={{ fontSize: 14, lineHeight: 18 }}>
            {sub}
          </T>
        ) : null}
      </View>
      <View style={[{ width: 26, height: 26, borderRadius: one ? 13 : 7, alignItems: 'center', justifyContent: 'center' }, on ? { backgroundColor: INK } : { borderWidth: 1.8, borderColor: 'rgba(255, 255, 255, 0.55)' }]}>
        {on ? <Icon name="check" size={16} color={AMBER} strokeWidth={2.6} /> : null}
      </View>
    </Pressable>
  );
}

/** The dates on offer, for a trip that has none yet. */
function Weekends({ windows, a, set }: { windows: Window[]; a: Answers; set: (p: Partial<Answers>) => void }) {
  const none = !a.free.length && a.dates_ok === false;
  return (
    <Col gap={8}>
      {windows.map((w) => {
        const k = windowKey(w);
        const on = a.free.includes(k);
        const n = daysIn(w.start, w.end);
        return <Pick key={k} label={range(w.start, w.end)} sub={[w.label ? `${w.label} weekend` : null, `${n} days`].filter(Boolean).join(', ')} on={on} onPress={() => set({ free: on ? a.free.filter((x) => x !== k) : [...a.free, k], dates_ok: null, dates_for: null })} />;
      })}
      <Pick label="None of these work" on={none} onPress={() => set({ free: [], dates_ok: none ? null : false, dates_for: null })} />
    </Col>
  );
}

function Money({ a, set }: { a: Answers; set: (p: Partial<Answers>) => void }) {
  // An amount from an older answer that isn't one of the steps stands on the nearest.
  const i = a.max_budget == null ? null : SPENDS.reduce((best, v, k) => (Math.abs(v - a.max_budget!) < Math.abs(SPENDS[best] - a.max_budget!) ? k : best), 0);
  const top = i === SPENDS.length - 1;
  const text = a.no_limit ? 'No limit' : a.max_budget == null ? 'Slide to your number' : `${inr(a.max_budget)}${top ? ' or more' : ''}`;
  const to = (k: number) => {
    haptic.select();
    set({ max_budget: SPENDS[k], no_limit: false });
  };
  return (
    <Col gap={14}>
      <T v="display" c={a.no_limit || a.max_budget != null ? AMBER : 'rgba(255, 255, 255, 0.5)'} style={{ fontSize: a.max_budget != null && !a.no_limit ? 64 : 38, lineHeight: 66 }}>
        {text}
      </T>
      <Slider value={a.no_limit ? null : i} steps={SPENDS.length} onChange={to} label="The most you can spend" text={text} />
      <Row between>
        <T v="caption" c="#C3CEE2">
          {inr(SPENDS[0])}
        </T>
        <T v="caption" c="#C3CEE2">
          {`${inr(SPENDS[SPENDS.length - 1])}+`}
        </T>
      </Row>
      <Pick label="No limit" sub="Whatever the group picks is fine" on={a.no_limit} onPress={() => set({ no_limit: !a.no_limit, max_budget: null })} />
    </Col>
  );
}
