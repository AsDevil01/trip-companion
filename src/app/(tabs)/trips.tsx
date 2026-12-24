import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Platform, Pressable, useWindowDimensions, View, ViewStyle } from 'react-native';

import { EMAIL_SIGN_IN } from '@/components/EmailSignIn';
import { Icon } from '@/components/Icon';
import { PaperStill } from '@/components/PaperStill';
import { EmptyWorld, TabPage, WordTabs } from '@/components/TabPage';
import { useGround } from '@/components/TripHead';
import { Button, Card, Col, Empty, Lamps, Row, Skeleton, T } from '@/components/ui';
import { myTrips } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { compactRange } from '@/lib/format';
import { partOfDay, phaseOf, type Phase } from '@/lib/journey';
import { tripMode } from '@/lib/mode';
import { motionTag } from '@/lib/motion';
import { onReturn } from '@/lib/offline';
import { whereIs } from '@/lib/paper/where';
import { isOld } from '@/lib/picks';
import { supabase } from '@/lib/supabase';
import { shareFrom } from '@/lib/transitions';
import type { Booking, Trip } from '@/lib/types';
import { useTheme } from '@/theme';
import { radius } from '@/theme/tokens';

type Progress = Record<string, Booking[]>;
const pointer: ViewStyle = Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : {};

export default function MyTrips() {
  const { c } = useTheme();
  const { profile, isGuest, user } = useAuth();
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const ts = await myTrips();
      setTrips(ts);
      if (!ts.length) setProgress({});
      if (ts.length) {
        const { data } = await supabase.from('bookings').select('trip_id, kind, title, status, details').in('trip_id', ts.map((t) => t.id));
        const p: Progress = {};
        for (const b of (data ?? []) as Booking[]) if (!isOld(b)) (p[b.trip_id] ??= []).push(b);
        setProgress(p);
      }
    } catch {
      setTrips((old) => old ?? []);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      return onReturn(load);
    }, [load]),
  );

  const { width } = useWindowDimensions();
  const wide = Platform.OS === 'web' && width >= 900;
  const list = (trips ?? []).filter((t) => (phaseOf(t, progress?.[t.id]).k === 'over') === (tab === 'past'));

  return (
    <TabPage
      title="Trips"
      max={wide && list.length > 1 ? 960 : undefined}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
      right={trips?.length ? <WordTabs items={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'past', label: 'Past' }]} value={tab} onChange={setTab} /> : undefined}>
      {trips === null ? (
        <Col gap={14}>
          {[0, 1].map((i) => (
            <Card key={i} gap={8} style={{ height: 250, justifyContent: 'flex-end' }}>
              <Skeleton w="50%" h={14} />
              <Skeleton w="80%" />
            </Card>
          ))}
        </Col>
      ) : !trips.length ? (
        <EmptyWorld city={profile?.home_city || 'Bengaluru'} words="No trips yet" line="Plan one in about a minute, or open an invite link a friend sent you." />
      ) : !list.length ? (
        <Empty
          icon="luggage"
          title={tab === 'upcoming' ? 'Nothing coming up' : 'No past trips yet'}
          sub={tab === 'upcoming' ? 'Your finished trips are under Past.' : 'Trips move here after they end.'}
          action={tab === 'upcoming' ? <Button label="Plan a trip" grow={false} onPress={() => router.push('/plan')} /> : undefined}
        />
      ) : (
        <View style={wide ? { flexDirection: 'row', flexWrap: 'wrap', gap: 18 } : { gap: 16 }}>
          {list.map((t) => (
            <View key={t.id} style={wide ? { width: 'calc(50% - 9px)' as never } : undefined}>
              <TripCard t={t} booked={progress?.[t.id] ?? []} known={!!progress} />
            </View>
          ))}
        </View>
      )}
      {list.length ? <Button label="Plan a new trip" kind="secondary" icon="plus" grow={false} onPress={() => router.push('/plan')} /> : null}
      {EMAIL_SIGN_IN && isGuest && trips?.length && !user?.new_email ? (
        // A guest's trips live in this browser only, so say so where the trips are.
        <Pressable accessibilityRole="button" accessibilityLabel="Save your trips to your email" onPress={() => router.push('/you')} style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.sunSoft, borderRadius: radius.card, padding: 14 }, pointer]}>
          <Icon name="shield" size={18} color={c.sunText} />
          <View style={{ flex: 1 }}>
            <T v="label" c="sunText">
              Your trips are only on this browser
            </T>
            <T v="caption" c="textSecondary">
              Add your email on the You tab to keep them and open them on any phone.
            </T>
          </View>
          <Icon name="chevron-right" size={16} color={c.sunText} />
        </Pressable>
      ) : null}
    </TabPage>
  );
}

/** A trip as its place: your group standing in it, a lamp lit for each thing booked. */
function TripCard({ t, booked, known }: { t: Trip; booked: Booking[]; known: boolean }) {
  const { c } = useTheme();
  const place = t.destination ?? t.title;
  const w = useMemo(() => whereIs(place, t.theme, t.title), [place, t.theme, t.title]);
  const ground = useGround(w.at, false);
  const phase = phaseOf(t, booked);
  const over = phase.k === 'over';
  const total = booked.length;
  const done = booked.filter((b) => b.status !== 'to_book').length;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.title}
      onPress={() => {
        const el = typeof document !== 'undefined' ? document.querySelector(`[data-share="${t.id}"]`) : null;
        shareFrom(el, place);
        router.push(`/trip/${t.id}`);
      }}
      style={({ pressed }) => [{ backgroundColor: ground, borderRadius: radius.card, overflow: 'hidden', transform: [{ translateY: pressed ? 1 : 0 }], ...({ boxShadow: pressed ? 'none' : c.heroShadow } as ViewStyle) }, pointer]}>
      <View {...motionTag({ share: t.id })}>
        <PaperStill id={w.id} place={w.name} name={w.say} local={w.local} at={w.at} people={t.travellers} mode={tripMode(t)} lit={over ? 1 : total ? done / total : 0.4} roof={0.97} style={{ height: 206 }} />
      </View>
      <View style={{ position: 'absolute', top: 12, right: 12, backgroundColor: '#FFFFFF', borderRadius: 6, paddingVertical: 5, paddingHorizontal: 9, ...({ boxShadow: '0 1px 0 rgba(6, 18, 48, 0.5), 0 3px 8px -2px rgba(6, 18, 48, 0.4)' } as ViewStyle) }}>
        <T v="label" c="#0F1B2E">
          {countdown(phase)}
        </T>
      </View>
      <View style={{ paddingHorizontal: 16, paddingBottom: 15, paddingTop: 2, marginTop: -1, backgroundColor: ground, gap: 8 }}>
        <View style={{ gap: 1 }}>
          <T v="title" c="#FFFFFF" lines={1}>
            {t.title}
          </T>
          <T v="caption" c="#C9D3E2" lines={1}>
            {[compactRange(t.start_date, t.end_date), `${t.travellers} ${t.travellers === 1 ? 'person' : 'people'}`].filter(Boolean).join(', ')}
          </T>
        </View>
        {total ? (
          <Row gap={12}>
            <Lamps done={done} total={total} style={{ flex: 1 }} />
            <T v="label" c="#C9D3E2">
              {done === total ? 'All booked' : `${done} of ${total} booked`}
            </T>
          </Row>
        ) : known && !over ? (
          <T v="label" c="#C9D3E2">
            Nothing to book yet
          </T>
        ) : null}
      </View>
    </Pressable>
  );
}

function countdown(p: Phase): string {
  switch (p.k) {
    case 'none':
      return 'No dates yet';
    case 'ahead':
      return p.days === 1 ? 'You leave tomorrow' : p.days < 14 ? `In ${p.days} days` : `In ${Math.round(p.days / 7)} weeks`;
    case 'leaving':
      return `Leaving ${partOfDay(p.ride.at)}`;
    case 'going':
      return 'On the way';
    case 'there':
      return 'Happening now';
    case 'home':
      return 'On the way home';
    case 'over':
      return 'Done';
  }
}
