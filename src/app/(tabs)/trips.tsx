import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Postcards, TabHeader } from '@/components/Brand';
import { EMAIL_SIGN_IN } from '@/components/EmailSignIn';
import { Icon } from '@/components/Icon';
import { Glass, Photo, PressScale, shadow } from '@/components/photo';
import { shareFrom } from '@/lib/transitions';
import { Button, Card, Col, Empty, MAX_W, Row, Seg, Skeleton, T } from '@/components/ui';
import { myTrips } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { compactRange, isoDay, parseDay } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import type { Trip } from '@/lib/types';
import { useTheme } from '@/theme';

type Progress = Record<string, { done: number; total: number }>;

export default function MyTrips() {
  const { c, dark } = useTheme();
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
        const { data } = await supabase.from('bookings').select('trip_id,status').in('trip_id', ts.map((t) => t.id));
        const p: Progress = {};
        for (const b of data ?? []) {
          p[b.trip_id] ??= { done: 0, total: 0 };
          p[b.trip_id].total += 1;
          if (b.status !== 'to_book') p[b.trip_id].done += 1;
        }
        setProgress(p);
      }
    } catch {
      setTrips([]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const today = isoDay(new Date());
  const list = (trips ?? []).filter((t) => (tab === 'upcoming' ? !t.end_date || t.end_date >= today : t.end_date && t.end_date < today));

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.page }}>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 124, gap: 14, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <TabHeader eyebrow={trips?.length ? `${trips.length} ${trips.length === 1 ? 'trip' : 'trips'}` : 'Your trips'} title="Trips" />
        <Seg items={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'past', label: 'Past' }]} value={tab} onChange={setTab} />
        {trips === null ? (
          <Col gap={10}>
            {[0, 1].map((i) => (
              <Card key={i} gap={8}>
                <Skeleton w="50%" h={14} />
                <Skeleton w="80%" />
              </Card>
            ))}
          </Col>
        ) : list.length === 0 && tab === 'upcoming' ? (
          <Postcards city={profile?.home_city || 'Bengaluru'} title="No trips yet" sub="Tap a postcard to plan it, or open an invite link a friend sent you." />
        ) : list.length === 0 ? (
          <Empty
            icon="luggage"
            title={tab === 'upcoming' ? 'No trips yet' : 'No past trips yet'}
            sub={tab === 'upcoming' ? 'Plan one in a minute, or open an invite link a friend sent you.' : 'Trips show up here after they end.'}
            action={tab === 'upcoming' ? <Button label="Plan a trip" icon="sparkles" grow={false} onPress={() => router.push('/plan')} /> : undefined}
          />
        ) : (
          list.map((t) => {
            const p = progress?.[t.id];
            const pct = p && p.total ? p.done / p.total : 0;
            return (
              <PressScale key={t.id} label={t.title} onPress={() => {
                const el = typeof document !== 'undefined' ? document.querySelector(`[data-share="${t.id}"]`) : null;
                shareFrom(el, t.destination ?? t.title);
                router.push(`/trip/${t.id}`);
              }} style={[{ backgroundColor: c.card, borderRadius: 10, overflow: 'hidden', borderWidth: 0.5, borderColor: c.hairline }, dark ? null : shadow(0.1)]}>
                <Photo shareId={t.id} place={t.destination ?? t.title} theme={t.theme} shade="bottom" style={{ height: 168 }}>
                  <View style={{ position: 'absolute', top: 10, left: 10 }}>
                    <Glass label={countdown(t.start_date, t.end_date, today)} icon="calendar" />
                  </View>
                  <View style={{ position: 'absolute', left: 14, right: 14, bottom: 10, gap: 1 }}>
                    <T v="display" c="#FFFFFF" lines={1}>
                      {t.title}
                    </T>
                    <T v="caption" c="rgba(255,255,255,0.88)" lines={1}>
                      {[compactRange(t.start_date, t.end_date), t.destination, `${t.travellers} ${t.travellers === 1 ? 'person' : 'people'}`].filter(Boolean).join(' · ')}
                    </T>
                  </View>
                </Photo>
                <View style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 6 }}>
                  <Row between>
                    <T v="caption" c="textSecondary">
                      {p && p.total ? `${p.done} of ${p.total} bookings done` : progress ? 'Nothing to book yet' : ' '}
                    </T>
                    <T v="label" c="link">
                      Open
                    </T>
                  </Row>
                  {p && p.total ? (
                    <View style={{ height: 6, borderRadius: 3, backgroundColor: c.segTrack, overflow: 'hidden' }}>
                      <View style={{ width: `${Math.round(pct * 100)}%`, height: 6, backgroundColor: pct >= 1 ? c.booked : c.sun, borderRadius: 3 }} />
                    </View>
                  ) : null}
                </View>
              </PressScale>
            );
          })
        )}
        {list.length ? <Button label="Plan a new trip" kind="secondary" icon="plus" grow={false} onPress={() => router.push('/plan')} /> : null}
        {EMAIL_SIGN_IN && isGuest && trips?.length && !user?.new_email ? (
          // A guest's trips live in this browser only, so say so where the trips are.
          <PressScale label="Save your trips to your email" onPress={() => router.push('/you')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.sunSoft, borderRadius: 10, padding: 14 }}>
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
          </PressScale>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function countdown(start: string | null, end: string | null, today: string) {
  const a = parseDay(start);
  const t = parseDay(today);
  if (!a || !t) return 'Dates to pick';
  const days = Math.round((a.getTime() - t.getTime()) / 86_400_000);
  if (end && end < today) return 'Done';
  if (days <= 0) return 'Happening now';
  if (days === 1) return 'Tomorrow';
  if (days < 14) return `In ${days} days`;
  return `In ${Math.round(days / 7)} weeks`;
}
