import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { HeaderArt } from '@/components/HeaderArt';
import { Button, Card, Empty, Field, Loading, Screen, T, useToast } from '@/components/ui';
import { joinTrip, tripPreview } from '@/lib/api';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { range } from '@/lib/format';

type Preview = Awaited<ReturnType<typeof tripPreview>>;

export default function Join() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { profile, setName, googleEnabled } = useAuth();
  const toast = useToast();
  const [p, setP] = useState<Preview | null | undefined>(undefined);
  const [name, setNameText] = useState(profile?.name ?? '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    tripPreview(String(token))
      .then((x) => {
        setP(x);
        track('invite_opened', { found: !!x });
      })
      .catch(() => setP(null));
  }, [token]);

  if (p === undefined) return <Loading label="Opening invite…" />;
  if (p === null)
    return (
      <Screen>
        <Empty icon="alert" title="This invite doesn't work" sub="Ask your friend to send the link again." action={<Button label="Go to the app" grow={false} onPress={() => router.replace('/')} />} />
      </Screen>
    );

  const join = async () => {
    setBusy(true);
    try {
      if (name.trim() && name.trim() !== profile?.name) await setName(name);
      const id = await joinTrip(String(token), name.trim() || undefined);
      router.replace(`/trip/${id}`);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={{ borderRadius: 16, overflow: 'hidden' }}>
        <HeaderArt theme={p.theme} height={110} />
      </View>
      <T v="caption" c="textSecondary">
        {`${p.owner_name || 'A friend'} invited you`}
      </T>
      <T v="display">{p.title}</T>
      <T v="caption" c="textSecondary">
        {[p.destination, range(p.start_date, p.end_date), `${p.member_count} in the trip`].filter(Boolean).join(' · ')}
      </T>
      <Card gap={6}>
        <T v="body">See the plan, chat with everyone, book your part and split costs.</T>
      </Card>
      {!profile?.name ? <Field label="Your name" value={name} onChangeText={setNameText} placeholder="What friends call you" maxLength={40} /> : null}
      <Button label="Join the trip" grow={false} loading={busy} disabled={!profile?.name && !name.trim()} onPress={join} />
      <T v="caption" c="textSecondary" center>
        {googleEnabled
          ? 'No sign-up needed. You can add Google later to use it on another phone.'
          : 'No sign-up needed. Come back in this same browser to find the trip again.'}
      </T>
    </Screen>
  );
}
