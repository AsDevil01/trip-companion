import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Avatar, Button, Card, Col, Field, ListRow, Notice, Row, Screen, Sheet, T, useToast } from '@/components/ui';
import { track } from '@/lib/analytics';
import { sendFeedback } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useTheme } from '@/theme';

export default function You() {
  const { profile, isGuest, user, setName, signInWithGoogle, signOut, problem, googleEnabled } = useAuth();
  const { mode } = useTheme();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [name, setNameText] = useState(profile?.name ?? '');
  const [feedback, setFeedback] = useState('');
  const [sendingFb, setSendingFb] = useState(false);

  const google = async () => {
    const err = await signInWithGoogle('/you');
    if (err) toast(err);
  };

  return (
    <Screen>
      <T v="display">You</T>
      <Row gap={12}>
        <Avatar name={profile?.name ?? (isGuest ? 'G' : user?.email)} size={52} />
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

      <Card gap={0} style={{ paddingVertical: 2 }}>
        <ListRow icon="palette" title="Appearance" right={mode === 'system' ? 'Match phone' : mode === 'dark' ? 'Dark' : 'Light'} onPress={() => router.push('/appearance')} />
        <ListRow icon="shield" title="Privacy and data" onPress={() => router.push('/privacy')} />
        <ListRow icon="help" title="How this test works" onPress={() => router.push('/about')} last />
      </Card>

      <Card gap={8}>
        <T v="bodyStrong">Tell us what to fix</T>
        <T v="caption" c="textSecondary">
          Anything confusing, broken or missing. It goes straight to the team.
        </T>
        <Field value={feedback} onChangeText={setFeedback} multiline placeholder="The bookings screen was confusing because…" />
        <Button
          label="Send feedback"
          kind="secondary"
          grow={false}
          loading={sendingFb}
          disabled={feedback.trim().length < 3}
          onPress={async () => {
            setSendingFb(true);
            try {
              await sendFeedback(feedback, 'you');
              track('feedback', { screen: 'you', length: feedback.trim().length });
              setFeedback('');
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
