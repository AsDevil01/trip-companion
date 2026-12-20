import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import { EMPTY_PREFS, PrefsForm, prefsReady } from '@/components/Group';
import { Icon } from '@/components/Icon';
import { Hero, shadow } from '@/components/photo';
import { Button, Card, Chip, Col, Empty, Eyebrow, Field, Loading, Row, Screen, T, useToast } from '@/components/ui';
import { claimTripPerson, joinTrip, tripPreview } from '@/lib/api';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { range } from '@/lib/format';
import { declineInvite, previewPeople, type Prefs, savePrefs } from '@/lib/group';
import { supabase } from '@/lib/supabase';
import type { TripPerson } from '@/lib/types';
import { useTheme } from '@/theme';

type Preview = Awaited<ReturnType<typeof tripPreview>>;

/** A friend opens the invite: says "I'm in" or "Can't make it", then answers a few taps about what they like. */
export default function Join() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { profile, setName, googleEnabled, user } = useAuth();
  const { c, dark } = useTheme();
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

  if (p === undefined) return <Loading label="Opening invite…" />;
  if (p === null)
    return (
      <Screen>
        <Empty icon="alert" title="This invite doesn't work" sub="Ask your friend to send the link again." action={<Button label="Go to the app" grow={false} onPress={() => router.replace('/')} />} />
      </Screen>
    );

  const needName = !profile?.name && !name.trim();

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
  // The invite opens big: the place fills the screen, so the first look sells the trip.
  const header =
    step === 'invite' ? (
      <Hero place={p.destination ?? p.title} theme={p.theme} height={500}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 0.5, borderColor: 'rgba(255,255,255,0.32)', borderRadius: 999, paddingVertical: 5, paddingLeft: 5, paddingRight: 12, marginBottom: 10, ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' } as object) : {}) }}>
          <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#F4C77B', alignItems: 'center', justifyContent: 'center' }}>
            <T v="label" c="#0F1B2E">
              {inviter.charAt(0).toUpperCase()}
            </T>
          </View>
          <T v="label" c="#FFFFFF">
            {already ? 'Your trip' : `${inviter} invited you`}
          </T>
        </View>
        <T v="hero" c="#FFFFFF" lines={3} style={[{ fontSize: 42, lineHeight: 46, letterSpacing: -1 }, Platform.OS === 'web' ? ({ textShadow: '0 2px 24px rgba(0,0,0,0.35)' } as object) : null]}>
          {p.title}
        </T>
        <Row gap={6} wrap style={{ marginTop: 8, marginBottom: 44 }}>
          {[range(p.start_date, p.end_date), p.destination, count > 1 ? `${count} going` : null].filter(Boolean).map((x) => (
            <View key={String(x)} style={{ backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 999, paddingVertical: 5, paddingHorizontal: 10 }}>
              <T v="label" c="#FFFFFF">
                {x}
              </T>
            </View>
          ))}
        </Row>
      </Hero>
    ) : (
      <Hero place={p.destination ?? p.title} theme={p.theme} height={210}>
        <T v="eyebrow" c="rgba(255,255,255,0.9)">
          {already ? 'Your trip' : `${inviter} invited you`}
        </T>
        <T v="display" c="#FFFFFF" style={{ fontSize: 32, lineHeight: 37 }} lines={2}>
          {p.title}
        </T>
        <T v="caption" c="rgba(255,255,255,0.92)" style={{ marginBottom: 10 }}>
          {[range(p.start_date, p.end_date), p.destination].filter(Boolean).join(' · ')}
        </T>
      </Hero>
    );

  if (step === 'declined')
    return (
      <Screen>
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
      <Screen>
        {header}
        <Card gap={14} style={{ padding: 18 }}>
          <Col gap={4}>
            <Eyebrow c="sunText">{"You're in"}</Eyebrow>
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
            <Row gap={8} style={{ backgroundColor: c.tag, borderRadius: 14, padding: 10 }}>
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

  return (
    <Screen>
      {header}
      <Card gap={12} style={{ marginTop: -38, padding: 18, ...shadow(dark ? 0.4 : 0.12) }}>
        <Eyebrow>{count > 1 ? `${count} going` : 'Who is going'}</Eyebrow>
        <Row gap={10}>
          <View style={{ flexDirection: 'row' }}>
            {going.slice(0, 5).map((n, i) => (
              <View key={i} style={{ width: 34, height: 34, borderRadius: 17, marginLeft: i ? -9 : 0, backgroundColor: c.tag, borderWidth: 2, borderColor: c.card, alignItems: 'center', justifyContent: 'center' }}>
                <T v="label" c="tagText">
                  {(n || '?').charAt(0).toUpperCase()}
                </T>
              </View>
            ))}
            {people.waiting ? (
              <View style={{ width: 34, height: 34, borderRadius: 17, marginLeft: going.length ? -9 : 0, backgroundColor: c.sunken, borderWidth: 2, borderColor: c.card, alignItems: 'center', justifyContent: 'center' }}>
                <T v="label" c="textSecondary">{`+${people.waiting}`}</T>
              </View>
            ) : null}
          </View>
          <T v="caption" c="textSecondary" style={{ flex: 1 }}>
            {[going.slice(0, 3).join(', ') + (going.length > 3 ? ` and ${going.length - 3} more` : ''), people.waiting ? `${people.waiting} not joined yet` : null].filter(Boolean).join(' · ')}
          </T>
        </Row>
        <T v="body">See the plan, vote on stays and rides, chat with everyone and split costs.</T>
      </Card>
      {!already && !profile?.name ? <Field label="Your name" value={name} onChangeText={setNameText} placeholder="What friends call you" maxLength={40} /> : null}
      {already ? (
        <Button label="You're in this trip · Open it" grow={false} onPress={() => router.replace(`/trip/${p.trip_id}`)} />
      ) : (
        <Row gap={10}>
          <Button label="I'm in" icon="check" loading={busy === 'in'} disabled={needName || !!busy} onPress={join} />
          <Button label="Can't make it" kind="secondary" loading={busy === 'out'} disabled={needName || !!busy} onPress={decline} />
        </Row>
      )}
      <T v="caption" c="textSecondary" center>
        {googleEnabled
          ? 'No app to install and no sign-up. You can add Google later to use it on another phone.'
          : 'No app to install and no sign-up. To open the trip on another phone later, add your email on the You tab.'}
      </T>
    </Screen>
  );
}
