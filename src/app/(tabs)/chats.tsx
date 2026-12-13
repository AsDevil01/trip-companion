import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { Photo, PressScale } from '@/components/photo';
import { Button, Card, Col, Empty, Eyebrow, MAX_W, Row, Skeleton, T } from '@/components/ui';
import { myTrips } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ago, compactRange, firstName } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import type { Message, Trip } from '@/lib/types';
import { useTheme } from '@/theme';

type ChatRow = { trip: Trip; last: Message | null; who: string };

/** Every trip's group chat in one list, the latest first. */
export default function Chats() {
  const { c } = useTheme();
  const { user } = useAuth();
  const [rows, setRows] = useState<ChatRow[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const trips = await myTrips();
      if (!trips.length) return setRows([]);
      const { data } = await supabase
        .from('messages')
        .select('id,trip_id,user_id,kind,body,payload,visible_to,created_at')
        .in('trip_id', trips.map((t) => t.id))
        .order('created_at', { ascending: false })
        .limit(400);
      const latest = new Map<string, Message>();
      for (const m of (data ?? []) as Message[]) if (!latest.has(m.trip_id) && (m.body || m.kind === 'poll')) latest.set(m.trip_id, m);
      const ids = [...new Set([...latest.values()].map((m) => m.user_id).filter((x): x is string => !!x && x !== user?.id))];
      const names = new Map<string, string>();
      if (ids.length) for (const p of ((await supabase.from('profiles').select('id,name').in('id', ids)).data ?? []) as { id: string; name: string | null }[]) names.set(p.id, firstName(p.name) || 'Someone');
      const out = trips.map((t) => {
        const m = latest.get(t.id) ?? null;
        const who = !m ? '' : m.kind === 'ai' || m.kind === 'proposal' ? 'Trip AI' : m.kind === 'system' || m.kind === 'action' ? '' : m.user_id === user?.id ? 'You' : names.get(m.user_id ?? '') ?? 'Someone';
        return { trip: t, last: m, who };
      });
      out.sort((a, b) => (b.last?.created_at ?? b.trip.created_at).localeCompare(a.last?.created_at ?? a.trip.created_at));
      setRows(out);
    } catch {
      setRows([]);
    }
  }, [user?.id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.page }}>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 124, gap: 14, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <Col gap={2}>
          <Eyebrow>Group chats</Eyebrow>
          <T v="hero">Chats</T>
        </Col>
        <T v="caption" c="textSecondary">
          Each trip has one chat for everyone going, with Trip AI in it. Ask it to move a day, change the stay or split a bill.
        </T>
        {rows === null ? (
          <Col gap={10}>
            {[0, 1, 2].map((i) => (
              <Card key={i} gap={8}>
                <Skeleton w="45%" h={14} />
                <Skeleton w="85%" />
              </Card>
            ))}
          </Col>
        ) : rows.length === 0 ? (
          <Empty icon="message" title="No chats yet" sub="Plan a trip and its group chat opens here." action={<Button label="Plan a trip" icon="sparkles" grow={false} onPress={() => router.push('/plan')} />} />
        ) : (
          <Card pad={false} gap={0}>
            {rows.map((r, i) => (
              <PressScale key={r.trip.id} label={`Open the ${r.trip.title} chat`} onPress={() => router.push(`/trip/${r.trip.id}/chat`)}>
                <Row gap={12} style={{ paddingVertical: 13, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.hairline }}>
                  <Photo place={r.trip.destination ?? r.trip.title} theme={r.trip.theme} round={16} style={{ width: 52, height: 52 }} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Row between>
                      <T v="bodyStrong" lines={1} style={{ flex: 1 }}>
                        {r.trip.title}
                      </T>
                      <T v="label" c="mute">
                        {r.last ? ago(r.last.created_at) : compactRange(r.trip.start_date, r.trip.end_date)}
                      </T>
                    </Row>
                    <T v="caption" c="textSecondary" lines={2} mask>
                      {r.last ? `${r.who ? `${r.who}: ` : ''}${preview(r.last)}` : 'No messages yet. Say hello to the group.'}
                    </T>
                  </View>
                  <Icon name="chevron-right" size={18} color={c.mute} />
                </Row>
              </PressScale>
            ))}
          </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function preview(m: Message) {
  if (m.kind === 'poll') return 'Started a vote';
  return (m.body ?? '').replace(/\s+/g, ' ').trim();
}
