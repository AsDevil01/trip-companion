import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Avatar, Button, Card, Chip, Col, Eyebrow, Field, ListRow, Notice, Row, Screen, Sheet, T, useToast } from '@/components/ui';
import { track } from '@/lib/analytics';
import { type FeedbackCategory, sendFeedback } from '@/lib/api';
import { type Taste, useAuth } from '@/lib/auth';
import { inr } from '@/lib/format';
import { offlineFiles } from '@/lib/offline';
import { PushState, pushState } from '@/lib/push';
import { useTheme } from '@/theme';

export default function You() {
  const { profile, isGuest, user, setName, signInWithGoogle, signOut, problem, googleEnabled } = useAuth();
  const { mode, c } = useTheme();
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
  useEffect(() => {
    let on = true;
    offlineFiles().then((n) => on && setSaved(n));
    pushState()
      .then((p) => on && setPush(p))
      .catch(() => {});
    return () => {
      on = false;
    };
  }, []);

  const google = async () => {
    const err = await signInWithGoogle('/you');
    if (err) toast(err);
  };

  return (
    <Screen nav>
      <Col gap={2}>
        <Eyebrow>Profile and settings</Eyebrow>
        <T v="hero">You</T>
      </Col>
      <Row gap={14} style={{ backgroundColor: c.card, borderRadius: 20, padding: 16, ...({ boxShadow: c.cardShadow } as object) }}>
        <Avatar name={profile?.name ?? (isGuest ? 'G' : user?.email)} size={56} />
        <View style={{ flex: 1, gap: 1 }}>
          <T v="bodyStrong">{profile?.name || (isGuest ? 'Guest' : user?.email)}</T>
          <T v="caption" c="textSecondary">
            {isGuest ? 'Guest · trips stay on this browser' : user?.email ?? 'Signed in'}
          </T>
        </View>
        <Button label="Edit" kind="ghost" small grow={false} onPress={() => { setNameText(profile?.name ?? ''); setEditing(true); }} />
      </Row>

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

      <Eyebrow>Trip AI</Eyebrow>
      <Card gap={0} style={{ paddingVertical: 2, marginTop: -6 }}>
        <ListRow icon="sparkles" title="What Trip AI remembers" sub={tasteLine(profile?.taste)} onPress={() => router.push('/memory' as never)} last />
      </Card>

      <Eyebrow>Settings</Eyebrow>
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
        <T v="bodyStrong">Tell us what to fix</T>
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
            onPress={async () => {
              await setName(name);
              setEditing(false);
            }}
          />
        </Col>
      </Sheet>
    </Screen>
  );
}

/** A short line of what Trip AI remembers, for the You tab. */
function tasteLine(t?: Taste | null): string {
  const bits = [t?.food === 'veg' ? 'Vegetarian' : null, t?.pace === 'packed' ? 'Packed days' : t?.pace === 'relaxed' ? 'Relaxed days' : null, t?.modes?.length ? t.modes.map((m) => (m === 'drive' ? 'own car' : m)).join(' or ') : null, t?.budget ? `about ${inr(t.budget)} each` : null, t?.notes ? 'and a note' : null].filter(Boolean) as string[];
  return bits.length ? bits.join(' · ') : 'Nothing yet. Tell it how you like to travel';
}

const FB_KINDS: { value: FeedbackCategory; label: string }[] = [
  { value: 'bug', label: 'Something broke' },
  { value: 'confusing', label: 'Confusing' },
  { value: 'ai', label: 'Trip AI' },
  { value: 'idea', label: 'Idea' },
  { value: 'praise', label: 'I like it' },
];
