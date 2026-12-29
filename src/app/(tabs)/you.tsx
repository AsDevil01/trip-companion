import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, View, ViewStyle } from 'react-native';

import { EmailSignIn } from '@/components/EmailSignIn';
import { Icon } from '@/components/Icon';
import { type Stamp, Stamps } from '@/components/Stamps';
import { TabPage } from '@/components/TabPage';
import { Button, Card, Chip, Col, Field, ListRow, Notice, Row, SectionTitle, Sheet, T, useToast } from '@/components/ui';
import { track } from '@/lib/analytics';
import { type FeedbackCategory, myTrips, sendFeedback } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { type Taste, useAuth } from '@/lib/auth';
import { inr, isoDay } from '@/lib/format';
import { tripMode } from '@/lib/mode';
import { offlineFiles } from '@/lib/offline';
import { PushState, pushState } from '@/lib/push';
import { whereIs } from '@/lib/world/where';
import { useTheme } from '@/theme';

export default function You() {
  const { profile, isGuest, user, setName, signInWithGoogle, signOut, problem, googleEnabled } = useAuth();
  const { mode, c, dark } = useTheme();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [name, setNameText] = useState(profile?.name ?? '');
  const [feedback, setFeedback] = useState('');
  const [fbKind, setFbKind] = useState<FeedbackCategory | null>(null);
  const [stars, setStars] = useState(0);
  const [sendingFb, setSendingFb] = useState(false);
  // Whether the app's files are kept on this device for use without signal.
  const [saved, setSaved] = useState<number | null>(null);
  const [push, setPush] = useState<PushState | null>(null);
  // What goes in the passport: trips, places and the people you've planned with.
  const [mine, setMine] = useState<{ trips: number; places: number; people: number; stamps: Stamp[] } | null>(null);
  useEffect(() => {
    let on = true;
    myTrips()
      .then(async (ts) => {
        const seen = new Set<string>();
        const stamps: Stamp[] = [];
        const today = isoDay(new Date());
        for (const t of ts) {
          // "Madikeri, Coorg, Karnataka" and "Coorg" are one place, and the stamp says the name people use.
          const place = whereIs((t.destination ?? t.title).trim()).say;
          if (!place || seen.has(place.toLowerCase())) continue;
          seen.add(place.toLowerCase());
          stamps.push({ place, date: t.start_date, over: !!t.end_date && t.end_date < today, mode: tripMode(t) });
        }
        const got = { trips: ts.length, places: seen.size, people: 0, stamps };
        if (on) setMine(got);
        if (!ts.length) return;
        const { data } = await supabase.from('trip_members').select('user_id').in('trip_id', ts.map((t) => t.id));
        const people = new Set((data ?? []).map((m) => m.user_id).filter((x) => x && x !== user?.id)).size;
        if (on && people) setMine({ ...got, people });
      })
      .catch(() => {});
    offlineFiles().then((n) => on && setSaved(n));
    pushState()
      .then((p) => on && setPush(p))
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [user?.id]);

  const google = async () => {
    const err = await signInWithGoogle('/you');
    if (err) toast(err);
  };

  return (
    <TabPage title="You">
      <View style={[{ backgroundColor: dark ? c.card : '#F8FBFA', borderRadius: 10, overflow: 'hidden' }, { boxShadow: c.cardShadow } as ViewStyle]}>
        {/* The passport: its inside page, with the fine wavy lines printed on real ones. */}
        <View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, opacity: dark ? 0.12 : 1 }, Platform.OS === 'web' ? ({ backgroundImage: GUILLOCHE, backgroundSize: '84px 28px' } as unknown as ViewStyle) : null]} />
        <View style={{ height: 6, backgroundColor: '#12244A' }} />
        <View style={[{ paddingHorizontal: 18, paddingTop: 14, paddingBottom: 14, gap: 10 }, Platform.OS === 'web' ? ({ '--stamp': dark ? 'normal' : 'multiply' } as object) : null]}>
          <Row between center={false}>
            <View style={{ flex: 1 }}>
              <T v="display" lines={1} style={{ fontSize: 34, lineHeight: 37 }}>
                {profile?.name || (isGuest ? 'Guest' : user?.email || 'You')}
              </T>
              <T v="caption" c="textSecondary">
                {mine?.trips ? `${mine.trips} ${mine.trips === 1 ? 'trip' : 'trips'}, ${mine.places} ${mine.places === 1 ? 'place' : 'places'}${mine.people ? `, ${mine.people} travel ${mine.people === 1 ? 'buddy' : 'buddies'}` : ''}` : isGuest ? 'Your trips stay on this browser' : (user?.email ?? 'Signed in')}
              </T>
            </View>
            <Button
              label="Edit name"
              kind="secondary"
              small
              grow={false}
              onPress={() => {
                setNameText(profile?.name ?? '');
                setEditing(true);
              }}
            />
          </Row>
          <Stamps list={mine?.stamps ?? null} />
        </View>
      </View>

      <EmailSignIn />

      {problem ? <Notice icon="alert" tone="warn">{problem}</Notice> : null}

      {isGuest && googleEnabled ? (
        <Card gap={8}>
          <T v="bodyStrong">Keep your trips safe</T>
          <T v="caption" c="textSecondary">
            Sign in with Google to see your trips on any phone. Everything you made as a guest stays.
          </T>
          <Button label="Continue with Google" icon="google" kind="secondary" grow={false} onPress={google} />
        </Card>
      ) : null}

      <Card gap={0} style={{ paddingVertical: 2 }}>
        <ListRow icon="sparkles" title="What Trip AI remembers" sub={tasteLine(profile?.taste)} onPress={() => router.push('/memory' as never)} last />
      </Card>

      <SectionTitle>Settings</SectionTitle>
      <Card gap={0} style={{ paddingVertical: 2, marginTop: -6 }}>
        <ListRow icon="palette" title="Appearance" right={mode === 'system' ? 'Match phone' : mode === 'dark' ? 'Dark' : 'Light'} onPress={() => router.push('/appearance')} />
        <ListRow icon="bell" title="Reminders" right={push === 'on' ? 'On' : push === 'blocked' ? 'Blocked' : push === 'unsupported' ? 'Not on this browser' : 'Off'} onPress={() => router.push('/reminders')} />
        <ListRow
          icon="wifi"
          title="Works without signal"
          sub={saved ? 'The app and the last 5 trips you opened stay on this phone' : 'Ready after your next visit with signal'}
          right={saved ? 'On' : undefined}
        />
        <ListRow icon="shield" title="Privacy and data" onPress={() => router.push('/privacy')} />
        <ListRow icon="help" title="How this test works" onPress={() => router.push('/about')} last />
      </Card>

      <Card gap={8}>
        <T v="title">Tell us what to fix</T>
        <T v="caption" c="textSecondary">
          Anything confusing, broken or missing. It goes straight to the team.
        </T>
        <Row gap={6} wrap>
          {FB_KINDS.map((k) => (
            <Chip key={k.value} label={k.label} selected={fbKind === k.value} onPress={() => setFbKind(fbKind === k.value ? null : k.value)} />
          ))}
        </Row>
        <Field value={feedback} onChangeText={setFeedback} multiline placeholder="The bookings screen was confusing because…" />
        <Row gap={4}>
          <T v="caption" c="textSecondary">
            How is it so far?
          </T>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${n} of 5`} onPress={() => setStars(stars === n ? 0 : n)} hitSlop={6}>
              <Icon name="star" size={20} color={n <= stars ? c.aiIcon : c.borderStrong} />
            </Pressable>
          ))}
        </Row>
        <Button
          label="Send feedback"
          kind="secondary"
          grow={false}
          loading={sendingFb}
          disabled={feedback.trim().length < 3}
          onPress={async () => {
            setSendingFb(true);
            try {
              await sendFeedback(feedback, 'you', { category: fbKind ?? undefined, rating: stars || undefined });
              track('feedback', { screen: 'you', length: feedback.trim().length, category: fbKind, rating: stars || null });
              setFeedback('');
              setFbKind(null);
              setStars(0);
              toast('Thanks! We read every note.');
            } catch {
              toast('Couldn’t send that. Check your internet and try again.');
            } finally {
              setSendingFb(false);
            }
          }}
        />
      </Card>

      {!isGuest ? <Button label="Sign out" kind="ghost" icon="logout" grow={false} onPress={signOut} /> : null}

      <Sheet visible={editing} onClose={() => setEditing(false)} title="Your name">
        <Col gap={10}>
          <Field value={name} onChangeText={setNameText} placeholder="What friends call you" autoFocus maxLength={40} />
          <Button
            label="Save"
            grow={false}
            disabled={!name.trim()}
            onPress={() => {
              setEditing(false);
              setName(name).catch((e: Error) => toast(e.message));
            }}
          />
        </Col>
      </Sheet>
    </TabPage>
  );
}

/** A short line of what Trip AI remembers, for the You tab. */
function tasteLine(t?: Taste | null): string {
  const bits = [t?.food === 'veg' ? 'Vegetarian' : null, t?.pace === 'packed' ? 'Packed days' : t?.pace === 'relaxed' ? 'Relaxed days' : null, t?.modes?.length ? t.modes.map((m) => (m === 'drive' ? 'own car' : m)).join(' or ') : null, t?.budget ? `about ${inr(t.budget)} each` : null, t?.notes ? 'and a note' : null].filter(Boolean) as string[];
  return bits.length ? bits.join(', ') : 'Nothing yet. Tell it how you like to travel';
}

const FB_KINDS: { value: FeedbackCategory; label: string }[] = [
  { value: 'bug', label: 'Something broke' },
  { value: 'confusing', label: 'Confusing' },
  { value: 'ai', label: 'Trip AI' },
  { value: 'idea', label: 'Idea' },
  { value: 'praise', label: 'I like it' },
];

// Two sets of waves in pale blue and rose, as an image that repeats.
const GUILLOCHE = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='84' height='28' fill='none' stroke-width='.7'>${[0, 7, 14, 21, 28].map((y) => `<path stroke='#bcd6e6' d='M0 ${y}q21 -11 42 0t42 0'/><path stroke='#efd3cd' d='M0 ${y + 3}q21 11 42 0t42 0'/>`).join('')}</svg>`,
)}")`;
