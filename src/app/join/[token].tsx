import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EMPTY_PREFS, PrefsForm, prefsReady } from '@/components/Group';
import { Icon } from '@/components/Icon';
import { PaperWorld } from '@/components/PaperWorld';
import { Faces, PlaceHead, Seam, useSky } from '@/components/TripHead';
import { Button, Card, Chip, Col, Empty, Field, Loading, Row, Screen, T, UnderClock, useToast } from '@/components/ui';
import { claimTripPerson, joinTrip, tripPreview } from '@/lib/api';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { useChrome } from '@/lib/chrome';
import { range } from '@/lib/format';
import { whereIs } from '@/lib/paper/where';
import { declineInvite, previewPeople, type Prefs, savePrefs } from '@/lib/group';
import { supabase } from '@/lib/supabase';
import type { TripPerson } from '@/lib/types';
import { useSteadyWindow } from '@/lib/window';
import { useTheme } from '@/theme';

type Preview = Awaited<ReturnType<typeof tripPreview>>;

/** A friend opens the invite: says "I'm in" or "Can't make it", then answers a few taps about what they like. */
export default function Join() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { profile, setName, googleEnabled, user } = useAuth();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useSteadyWindow();
  const toast = useToast();
  const [p, setP] = useState<Preview | null | undefined>(undefined);
  const [people, setPeople] = useState<{ names: string[]; waiting: number }>({ names: [], waiting: 0 });
  const [name, setNameText] = useState(profile?.name ?? '');
  const [busy, setBusy] = useState<'in' | 'out' | 'save' | null>(null);
  // Someone already in the trip (often the planner checking their own link) just opens it.
  const [already, setAlready] = useState(false);
  const [step, setStep] = useState<'invite' | 'answers' | 'declined'>('invite');
  const [tripId, setTripId] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<Prefs>(EMPTY_PREFS);
  const [unclaimed, setUnclaimed] = useState<TripPerson[]>([]);
  const [isMe, setIsMe] = useState<string | null>(null);
  const [datePoll, setDatePoll] = useState(false);
  const [ask, setAsk] = useState(false);
  const nameBox = useRef<{ focus: () => void } | null>(null);

  useEffect(() => {
    tripPreview(String(token))
      .then(async (x) => {
        if (x && user) {
          const { data } = await supabase.from('trip_members').select('user_id').eq('trip_id', x.trip_id).eq('user_id', user.id).maybeSingle();
          setAlready(!!data);
        }
        if (x) previewPeople(String(token)).then(setPeople).catch(() => {});
        setP(x);
        track('invite_opened', { found: !!x });
      })
      .catch(() => setP(null));
  }, [token, user]);

  const where = whereIs(p?.destination ?? p?.title ?? 'Trip', p?.theme, p?.title);
  const { ground, top } = useSky(where.at);
  useChrome(p ? top : null);

  if (p === undefined) return <Loading label="Opening invite…" />;
  if (p === null)
    return (
      <Screen>
        <Empty icon="alert" title="This invite doesn't work" sub="Ask your friend to send the link again." action={<Button label="Go to the app" grow={false} onPress={() => router.replace('/')} />} />
      </Screen>
    );

  // The buttons always answer: without a name they point to the box instead of standing there greyed out.
  const needName = !profile?.name && !name.trim();
  const named = (go: () => void) => () => {
    if (!needName) return go();
    setAsk(true);
    nameBox.current?.focus();
  };

  const join = async () => {
    setBusy('in');
    try {
      if (name.trim() && name.trim() !== profile?.name) await setName(name);
      const id = await joinTrip(String(token), name.trim() || undefined);
      track('invite_joined');
      setTripId(id);
      // Anything the planner added before they joined, and a date vote waiting for them.
      const [{ data: waiting }, { data: polls }] = await Promise.all([
        supabase.from('trip_people').select('*').eq('trip_id', id).is('claimed_by', null),
        supabase.from('messages').select('id,payload').eq('trip_id', id).eq('kind', 'poll').order('created_at', { ascending: false }).limit(10),
      ]);
      setUnclaimed((waiting ?? []) as TripPerson[]);
      setDatePoll((polls ?? []).some((m) => (m.payload as { type?: string; closed?: boolean } | null)?.type === 'dates' && !(m.payload as { closed?: boolean }).closed));
      setStep('answers');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const decline = async () => {
    setBusy('out');
    try {
      await declineInvite(String(token), name.trim() || profile?.name || undefined);
      track('invite_declined');
      setStep('declined');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const finish = async (save: boolean) => {
    if (!tripId) return;
    setBusy('save');
    try {
      if (isMe) await claimTripPerson(isMe);
      if (save && prefsReady(prefs)) {
        await savePrefs(tripId, prefs);
        track('prefs_saved', { from: 'invite' });
      }
      router.replace(datePoll ? (`/trip/${tripId}/chat` as never) : `/trip/${tripId}`);
    } catch (e) {
      toast((e as Error).message);
      setBusy(null);
    }
  };

  const going = people.names;
  const count = going.length + people.waiting;
  const inviter = p.owner_name || 'A friend';
  const place = p.destination ?? p.title;
  const dates = range(p.start_date, p.end_date);
  // First names, the organiser's first: "Asha, Ben and 2 more are going."
  const shown = going.filter((n) => n && n !== 'Guest').slice(0, 3);
  const rest = count - shown.length;
  const list = rest > 0 ? `${shown.join(', ')} and ${rest} more` : shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}` : shown[0];
  const whoGoes = shown.length ? `${list} ${count > 1 ? 'are' : 'is'} going.` : count > 1 ? `${count} people are going.` : '';
  // Once you say yes, there is one more person in the picture.
  const header = <PlaceHead place={place} theme={p.theme} hint={p.title} people={Math.max(1, going.length) + (step === 'answers' && !already ? 1 : 0)} title={step === 'answers' ? 'You’re in' : p.title} line={[step === 'answers' ? p.title : null, dates].filter(Boolean).join(', ')} />;

  if (step === 'declined')
    return (
      <Screen bleed>
        {header}
        <Card gap={8} style={{ padding: 18 }}>
          <T v="title">Got it, the group knows</T>
          <T v="body" c="textSecondary">
            {`We told everyone in ${p.title} you can't make it this time.`}
          </T>
          <Button label="Changed my mind, I'm in" kind="secondary" grow={false} loading={busy === 'in'} onPress={join} />
        </Card>
        <Button label="Plan a trip of your own" kind="ghost" grow={false} onPress={() => router.replace('/')} />
      </Screen>
    );

  if (step === 'answers')
    return (
      <Screen bleed>
        {header}
        <Card gap={14} style={{ padding: 18 }}>
          <Col gap={4}>
            <T v="title">What do you like?</T>
            <T v="caption" c="textSecondary">
              Four taps. The group sees it, and Trip AI uses it when it changes the plan.
            </T>
          </Col>
          {unclaimed.length ? (
            <Col gap={8}>
              <T v="label" c="textSecondary">
                The planner may have added you already. Which one is you?
              </T>
              <Row gap={6} wrap>
                {unclaimed.map((x) => (
                  <Chip key={x.id} label={x.name} selected={isMe === x.id} onPress={() => setIsMe(isMe === x.id ? null : x.id)} />
                ))}
              </Row>
            </Col>
          ) : null}
          <PrefsForm value={prefs} onChange={setPrefs} />
          {datePoll ? (
            <Row gap={8} style={{ backgroundColor: c.tag, borderRadius: 10, padding: 10 }}>
              <Icon name="calendar" size={16} color={c.tagText} />
              <T v="caption" c="tagText" style={{ flex: 1 }}>
                The group is voting on dates. You&apos;ll see the vote next.
              </T>
            </Row>
          ) : null}
          <Button label={datePoll ? 'Save and pick dates' : 'Save and open the trip'} grow={false} loading={busy === 'save'} disabled={!prefsReady(prefs) && !isMe} onPress={() => finish(true)} />
          <Button label="Skip for now" kind="ghost" grow={false} disabled={busy === 'save'} onPress={() => finish(false)} />
        </Card>
      </Screen>
    );

  // The invite opens big: the place fills the screen with the people going in it, so the first look sells the trip.
  // With the keyboard up, or on a very small phone, it gives way to the name box and the buttons.
  const wide = width >= 760;
  const picture = Math.max(height < 600 ? 150 : 320, height - (already || profile?.name ? 300 : 366) - insets.bottom);
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: ground }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <UnderClock />
        <PaperWorld id={where.id} place={where.name} name={where.say} local={where.local} at={where.at} people={Math.max(1, going.length)} height={picture} roof={1 - (insets.top + 24) / picture} label={`${where.say}, cut from paper, with everyone who is going`} />
        <Seam colour={ground} />
        <View style={{ width: '100%', maxWidth: wide ? 520 : undefined, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 4, paddingBottom: 18 + insets.bottom, gap: 14 }}>
          <Col gap={6}>
            <T v="bodyStrong" c="#F4C56E">
              {already ? 'Your trip' : `${inviter} invited you`}
            </T>
            <T v="display" c="#FFFFFF" lines={2} style={{ fontSize: p.title.length > 24 ? 27 : 32, lineHeight: p.title.length > 24 ? 30 : 35 }}>
              {p.title}
            </T>
            <Row gap={10} style={{ marginTop: 2 }}>
              <Faces people={(going.length ? going : [inviter]).map((n, i) => ({ user_id: String(i), name: n }))} ring={ground} size={28} />
              <T c="#D5DEEE" style={{ flex: 1, fontSize: 15, lineHeight: 20 }}>
                {[dates, whoGoes].filter(Boolean).join('. ')}
              </T>
            </Row>
          </Col>
          {!already && !profile?.name ? (
            <Col gap={6}>
              <Field ref={nameBox} accessibilityLabel="Your name" value={name} onChangeText={setNameText} placeholder="Your name, so they know it’s you" maxLength={40} autoComplete="given-name" returnKeyType="done" onSubmitEditing={named(join)} />
              {ask && needName ? (
                <T v="caption" c="#F4C56E">
                  Type your name first, so the group knows who said yes.
                </T>
              ) : null}
            </Col>
          ) : null}
          {already ? (
            <Button label="You're in. Open the trip" kind="amber" grow={false} onPress={() => router.replace(`/trip/${p.trip_id}`)} />
          ) : (
            <Row gap={10}>
              <Button label="I'm in" kind="amber" loading={busy === 'in'} disabled={!!busy} onPress={named(join)} />
              <Button label="Can't make it" kind="secondary" loading={busy === 'out'} disabled={!!busy} onPress={named(decline)} />
            </Row>
          )}
          <T v="caption" c="#A9B7D2">
            {`See the plan, vote on stays and rides, chat and split costs. ${googleEnabled ? 'No app to install and no sign-up; you can add Google later to use it on another phone.' : 'No app to install and no sign-up.'}`}
          </T>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
