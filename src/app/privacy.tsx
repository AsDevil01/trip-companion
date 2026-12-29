import { useEffect, useState } from 'react';

import { Back, Button, Card, Col, ListRow, Notice, Screen, Sheet, T, Toggle, useToast } from '@/components/ui';
import { setConsent, track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { getItem, setItem } from '@/lib/storage';
import { supabase } from '@/lib/supabase';

export default function Privacy() {
  const { user, signOut } = useAuth();
  const toast = useToast();
  const [analytics, setAnalytics] = useState(false);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    getItem<boolean | null>('consent.v1', null).then((v) => setAnalytics(v === true));
  }, []);

  const download = async () => {
    if (!user) return;
    const [trips, expenses, messages, answers] = await Promise.all([
      supabase.from('trips').select('*'),
      supabase.from('expenses').select('*').eq('created_by', user.id),
      supabase.from('messages').select('*').eq('user_id', user.id),
      supabase.from('trip_answers').select('*').eq('user_id', user.id),
    ]);
    const blob = JSON.stringify({ exported_at: new Date().toISOString(), trips: trips.data, my_expenses: expenses.data, my_messages: messages.data, my_private_answers: answers.data }, null, 2);
    if (typeof document !== 'undefined') {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([blob], { type: 'application/json' }));
      a.download = 'my-trip-data.json';
      a.click();
    }
    track('data_downloaded');
  };

  const [deleting, setDeleting] = useState(false);
  const deleteAll = async () => {
    if (!user) return;
    setDeleting(true);
    // Trips you own go away for everyone. In friends' trips your messages go and you leave the trip;
    // expenses stay so their totals still add up, under "Someone who left" once your name is cleared.
    const steps = [
      () => supabase.from('trips').delete().eq('owner_id', user.id),
      () => supabase.from('messages').delete().eq('user_id', user.id),
      () => supabase.from('trip_members').delete().eq('user_id', user.id),
      () => supabase.from('feedback').delete().eq('user_id', user.id),
      () => supabase.from('profiles').update({ name: null, home_city: null, taste: {} }).eq('id', user.id),
    ];
    for (const run of steps) {
      const { error } = await run();
      if (error) {
        setDeleting(false);
        toast('Couldn’t delete everything. Check your internet and try again.');
        return;
      }
    }
    track('data_deleted');
    setConfirm(false);
    setDeleting(false);
    await signOut();
    toast('Your trips, messages and name were deleted.');
  };

  return (
    <Screen>
      <Back label="You" href="/you" />
      <T v="display">Privacy and data</T>
      <Notice icon="shield">We never read your Gmail or see your card details. Tickets reach us only when you add a photo yourself, and we don&apos;t keep the photo.</Notice>
      <Notice icon="lock">Your dates, budget and what you won&apos;t do are kept where only you can read them. Trip AI uses them without your name, and the group only sees whether the trip fits everyone.</Notice>
      <Card gap={0} style={{ paddingVertical: 2 }}>
        <ListRow
          title="Help improve the app"
          sub="Screens, taps and recordings with typed text hidden"
          chevron={false}
          right={
            <Toggle
              on={analytics}
              onChange={(v) => {
                setAnalytics(v);
                setItem('consent.v1', v);
                setConsent(v);
              }}
              label="Help improve the app"
            />
          }
        />
        <ListRow title="AI answers" sub="Run on Google's free AI tier, which may use what you type to improve its products" chevron={false} last />
      </Card>
      <Card gap={0} style={{ paddingVertical: 2 }}>
        <ListRow icon="download" title="Download my data" sub="Trips, my expenses, messages and private answers" onPress={download} />
        <ListRow icon="trash" title="Delete my data" sub="Removes trips you own, your messages, answers and name" danger onPress={() => setConfirm(true)} last />
      </Card>
      <T v="caption" c="textSecondary">
        Built with India&apos;s DPDP rules in mind: only what the app needs, and you can take it or delete it.
      </T>
      <Sheet visible={confirm} onClose={() => setConfirm(false)} title="Delete your data?">
        <Col gap={10}>
          <T v="body">Trips you created are deleted for everyone in them. You leave friends&apos; trips and your messages go; expenses there stay so their totals still add up. This can&apos;t be undone.</T>
          <Button label="Delete everything" kind="danger" grow={false} loading={deleting} onPress={deleteAll} />
          <Button label="Keep it" kind="secondary" grow={false} onPress={() => setConfirm(false)} />
        </Col>
      </Sheet>
    </Screen>
  );
}
