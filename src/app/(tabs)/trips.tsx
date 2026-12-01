import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, Col, Empty, MAX_W, Row, Seg, Skeleton, T } from '@/components/ui';
import { myTrips } from '@/lib/api';
import { compactRange, isoDay } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import type { Trip } from '@/lib/types';
import { useTheme } from '@/theme';

type Progress = Record<string, { done: number; total: number }>;

export default function MyTrips() {
  const { c, trip: themeOf } = useTheme();
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [progress, setProgress] = useState<Progress>({});
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const ts = await myTrips();
      setTrips(ts);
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
        contentContainerStyle={{ padding: 20, gap: 12, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <T v="display">My trips</T>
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
        ) : list.length === 0 ? (
          <Empty
            icon="luggage"
            title={tab === 'upcoming' ? 'No trips yet' : 'No past trips yet'}
            sub={tab === 'upcoming' ? 'Plan one in a minute, or open an invite link a friend sent you.' : 'Trips show up here after they end.'}
            action={tab === 'upcoming' ? <Button label="Plan a trip" icon="sparkles" grow={false} onPress={() => router.push('/plan')} /> : undefined}
          />
        ) : (
          list.map((t) => {
            const p = progress[t.id];
            const pct = p && p.total ? p.done / p.total : 0;
            return (
              <Card key={t.id} pad={false} onPress={() => router.push(`/trip/${t.id}`)} style={{ overflow: 'hidden' }}>
                <View style={{ height: 8, backgroundColor: themeOf(t.theme).accent }} />
                <View style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 12, gap: 4 }}>
                  <Row between>
                    <T v="bodyStrong" style={{ flex: 1 }} lines={1}>
                      {t.title}
                    </T>
                    <T v="caption" c="textSecondary">
                      {compactRange(t.start_date, t.end_date)}
                    </T>
                  </Row>
                  <T v="caption" c="textSecondary" lines={1}>
                    {[t.destination, `${t.travellers} ${t.travellers === 1 ? 'person' : 'people'}`, p ? `${p.done} of ${p.total} booked` : null].filter(Boolean).join(' · ')}
                  </T>
                  {p && p.total ? (
                    <View style={{ height: 5, borderRadius: 3, backgroundColor: c.sunken, marginTop: 4, overflow: 'hidden' }}>
                      <View style={{ width: `${Math.round(pct * 100)}%`, height: 5, backgroundColor: c.booked }} />
                    </View>
                  ) : null}
                </View>
              </Card>
            );
          })
        )}
        {list.length ? <Button label="Plan a new trip" kind="secondary" icon="plus" grow={false} onPress={() => router.push('/plan')} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
