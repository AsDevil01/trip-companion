import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Hero, shadow } from '@/components/photo';
import { Button, Card, Empty, Field, Loading, Screen, T, useToast } from '@/components/ui';
import { joinTrip, tripPreview } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { range } from '@/lib/format';
import { useTheme } from '@/theme';

type Preview = Awaited<ReturnType<typeof tripPreview>>;

export default function Join() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { profile, setName, googleEnabled, user } = useAuth();
  const { dark } = useTheme();
  const toast = useToast();
  const [p, setP] = useState<Preview | null | undefined>(undefined);
  const [name, setNameText] = useState(profile?.name ?? '');
  const [busy, setBusy] = useState(false);
  // Someone already in the trip (often the planner checking their own link) just opens it.
  const [already, setAlready] = useState(false);

  useEffect(() => {
    tripPreview(String(token))
      .then(async (x) => {
        if (x && user) {
          const { data } = await supabase.from('trip_members').select('user_id').eq('trip_id', x.trip_id).eq('user_id', user.id).maybeSingle();
          setAlready(!!data);
        }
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
      <Hero place={p.destination ?? p.title} theme={p.theme} height={300}>
        <T v="label" c="rgba(255,255,255,0.88)">
          {already ? 'Your trip' : `${p.owner_name || 'A friend'} invited you`}
        </T>
        <T v="display" c="#FFFFFF" style={{ fontSize: 30, lineHeight: 36 }} lines={2}>
          {p.title}
        </T>
        <T v="caption" c="rgba(255,255,255,0.9)" style={{ marginBottom: 26 }}>
          {[range(p.start_date, p.end_date), `${p.member_count} ${p.member_count === 1 ? 'person' : 'people'} in the trip`].filter(Boolean).join(' · ')}
        </T>
      </Hero>
      <Card gap={6} style={{ marginTop: -34, padding: 16, ...shadow(dark ? 0.4 : 0.12) }}>
        <T v="bodyStrong">{p.destination ?? 'The plan is ready'}</T>
        <T v="body">See the plan, chat with everyone, book your part and split costs.</T>
      </Card>
      {!profile?.name ? <Field label="Your name" value={name} onChangeText={setNameText} placeholder="What friends call you" maxLength={40} /> : null}
      {already ? (
        <Button label="You're in this trip · Open it" grow={false} onPress={() => router.replace(`/trip/${p.trip_id}`)} />
      ) : (
        <Button label="Join the trip" grow={false} loading={busy} disabled={!profile?.name && !name.trim()} onPress={join} />
      )}
      <T v="caption" c="textSecondary" center>
        {googleEnabled
          ? 'No sign-up needed. You can add Google later to use it on another phone.'
          : 'No sign-up needed. Come back in this same browser to find the trip again.'}
      </T>
    </Screen>
  );
}
