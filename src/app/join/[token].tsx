import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MARIGOLD, Rings } from '@/components/Go';
import { Faces, PlaceHead, Seam, useSky } from '@/components/TripHead';
import { Button, Card, Col, Empty, Field, Loading, Row, Screen, T, UnderClock, useToast } from '@/components/ui';
import { World } from '@/components/World';
import { joinTrip, tripPreview } from '@/lib/api';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { useChrome } from '@/lib/chrome';
import { range } from '@/lib/format';
import { byText, leftText, previewGo, sayYes } from '@/lib/go';
import { declineInvite, previewPeople } from '@/lib/group';
import { supabase } from '@/lib/supabase';
import { useSteadyWindow } from '@/lib/window';
import { whereIs } from '@/lib/world/where';

type Preview = Awaited<ReturnType<typeof tripPreview>>;

/** A friend opens the invite: says "I'm in" or "Can't make it", then answers a few questions in private (trip/[id]/answers). */
export default function Join() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { profile, setName, googleEnabled, user } = useAuth();
  const insets = useSafeAreaInsets();
  const { width, height } = useSteadyWindow();
  const toast = useToast();
  const [p, setP] = useState<Preview | null | undefined>(undefined);
  const [people, setPeople] = useState<{ names: string[]; waiting: number }>({ names: [], waiting: 0 });
  const [name, setNameText] = useState(profile?.name ?? '');
  const [go, setGo] = useState<Awaited<ReturnType<typeof previewGo>>>(null);
  const [busy, setBusy] = useState<'in' | 'out' | null>(null);
  // Someone already in the trip (often the planner checking their own link) just opens it.
  const [already, setAlready] = useState(false);
  const [step, setStep] = useState<'invite' | 'declined'>('invite');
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
        if (x) setGo(await previewGo(String(token)).catch(() => null));
        setP(x);
        track('invite_opened', { found: !!x });
      })
      .catch(() => setP(null));
  }, [token, user]);

  const where = whereIs(p?.destination ?? 'Somewhere good', p?.theme, p?.destination ? p.title : null);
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
      track('invite_joined', { counted: go?.state === 'asking' });
      // "I'm in" is a yes when the trip is counting them.
      if (go && go.state !== 'off') await sayYes(id, true).catch(() => {});
      router.replace(`/trip/${id}/answers?new=1` as never);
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

  const going = people.names;
  const count = going.length + people.waiting;
  const inviter = p.owner_name || 'A friend';
  const place = p.destination ?? 'Somewhere good';
  const dates = range(p.start_date, p.end_date);
  // First names, the organiser's first: "Asha, Ben and 2 more are going."
  const shown = going.filter((n) => n && n !== 'Guest').slice(0, 3);
  const rest = count - shown.length;
  const list = rest > 0 ? `${shown.join(', ')} and ${rest} more` : shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}` : shown[0];
  // A trip friends are asked about before there is a place.
  const open = !p.destination;
  const whoGoes = shown.length ? `${list} ${count > 1 ? 'are' : 'is'} going.` : count > 1 ? `${count} people are going.` : '';
  const header = <PlaceHead place={place} theme={p.theme} hint={p.title} title={p.title} line={dates} />;
  const counting = go?.state === 'asking' && !!leftText(go.by);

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

  // The invite opens big: the place fills the screen, so the first look sells the trip.
  // With the keyboard up, or on a very small phone, it gives way to the name box and the buttons.
  const wide = width >= 760;
  const picture = Math.max(height < 360 ? 84 : height < 600 ? 150 : 320, height - (already || profile?.name ? 300 : 366) - (counting ? 96 : 0) - insets.bottom);
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: ground }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <UnderClock />
        <World id={where.id} place={where.name} name={where.say} local={where.local} at={where.at} height={picture} roof={1 - (insets.top + 24) / picture} note={!where.own} />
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
                {[open ? 'No place yet: you all decide' : dates, whoGoes].filter(Boolean).join('. ')}
              </T>
            </Row>
          </Col>
          {counting && go ? (
            <Row gap={13} style={{ backgroundColor: MARIGOLD, borderRadius: 11, paddingHorizontal: 15, paddingVertical: 13 }}>
              <Col gap={1} style={{ flex: 1 }}>
                <T v="bodyStrong" c="#0F1B2E" style={{ fontSize: 17, lineHeight: 21 }}>
                  {go.yes >= go.need - 1 && !already ? 'Your yes makes it happen' : `It’s on if ${go.need} say yes`}
                </T>
                <T c="#3A3524" style={{ fontSize: 14, lineHeight: 18 }}>
                  {`${go.yes} so far, until ${byText(new Date(go.by))}`}
                </T>
              </Col>
              <Rings names={Array.from({ length: Math.min(go.yes, 5) }, () => '✓')} need={Math.min(go.need, 5)} slip={{ bg: MARIGOLD, ink: '#0F1B2E', sub: '', soft: '' }} size={24} />
            </Row>
          ) : null}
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
            {`${open ? 'Say yes, then tick the weekends you can make and set your budget. Nobody sees those answers.' : 'Say yes, then set your dates and budget in private. Nobody sees those answers, only whether the trip fits everyone.'} ${googleEnabled ? 'No app to install and no sign-up; you can add Google later to use it on another phone.' : 'No app to install and no sign-up.'}`}
          </T>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
