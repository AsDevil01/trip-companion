import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, Pressable, View, ViewStyle } from 'react-native';

import { PaperStill } from '@/components/PaperStill';
import { EmptyWorld, TabPage } from '@/components/TabPage';
import { Col, Row, Skeleton, T } from '@/components/ui';
import { myTrips } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ago, compactRange, firstName } from '@/lib/format';
import { onReturn } from '@/lib/offline';
import { whereIs } from '@/lib/paper/where';
import { supabase } from '@/lib/supabase';
import type { Message, Trip } from '@/lib/types';
import { useTheme } from '@/theme';

type ChatRow = { trip: Trip; last: Message | null; who: string };

/** Every trip's group chat in one list, the latest first. */
export default function Chats() {
  const { user, profile } = useAuth();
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
      setRows((old) => old ?? []);
    }
  }, [user?.id]);

  useFocusEffect(
    useCallback(() => {
      load();
      return onReturn(load);
    }, [load]),
  );

  return (
    <TabPage
      title="Chats"
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}>
      {rows === null ? (
        <Col gap={22} style={{ paddingTop: 8 }}>
          {[0, 1, 2].map((i) => (
            <Row key={i} gap={14}>
              <Skeleton w={60} h={60} />
              <Col gap={8} style={{ flex: 1 }}>
                <Skeleton w="45%" h={14} />
                <Skeleton w="85%" />
              </Col>
            </Row>
          ))}
        </Col>
      ) : rows.length === 0 ? (
        <EmptyWorld city={profile?.home_city || 'Bengaluru'} words="No chats yet" line="Every trip has one chat for everyone going, with Trip AI in it. Plan a trip to open the first." />
      ) : (
        <>
          <T v="caption" c="textSecondary" style={{ fontSize: 15, lineHeight: 20, marginTop: -6 }}>
            One chat per trip, with Trip AI in it. Ask it to move a day, change the stay or split a bill.
          </T>
          <View>
            {rows.map((r, i) => (
              <ChatLine key={r.trip.id} r={r} first={!i} />
            ))}
          </View>
        </>
      )}
    </TabPage>
  );
}

function ChatLine({ r, first }: { r: ChatRow; first: boolean }) {
  const { c } = useTheme();
  const w = whereIs(r.trip.destination ?? r.trip.title, r.trip.theme, r.trip.title);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open the ${r.trip.title} chat`}
      onPress={() => router.push(`/trip/${r.trip.id}/chat`)}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderTopWidth: first ? 0 : 1, borderColor: c.border, opacity: pressed ? 0.7 : 1 }, Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null]}>
      <PaperStill id={w.id} place={w.name} at={w.at} people={Math.min(3, r.trip.travellers)} walk={0.25} style={{ width: 62, height: 62, borderRadius: 8, ...({ boxShadow: c.cardShadow } as ViewStyle) }} />
      <View style={{ flex: 1, gap: 2 }}>
        <Row between>
          <T v="bodyStrong" lines={1} style={{ flex: 1, fontSize: 17, lineHeight: 22 }}>
            {r.trip.title}
          </T>
          <T v="caption" c="mute">
            {r.last ? ago(r.last.created_at) : compactRange(r.trip.start_date, r.trip.end_date)}
          </T>
        </Row>
        <T v="caption" c="textSecondary" lines={2} mask style={{ fontSize: 15, lineHeight: 20 }}>
          {r.last ? `${r.who ? `${r.who}: ` : ''}${preview(r.last)}` : 'No messages yet. Say hello to the group.'}
        </T>
      </View>
    </Pressable>
  );
}

function preview(m: Message) {
  if (m.kind === 'poll') return 'Started a vote';
  return (m.body ?? '').replace(/\s+/g, ' ').trim();
}
