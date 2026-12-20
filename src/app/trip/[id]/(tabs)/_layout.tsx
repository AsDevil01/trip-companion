import { router, useLocalSearchParams, usePathname } from 'expo-router';
import { transitionPress } from '@/lib/transitions';
import { TabList, TabListProps, TabSlot, Tabs, TabTrigger, TabTriggerSlotProps } from 'expo-router/ui';
import { useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AskBar } from '@/components/AskBar';
import { Glass, GlassIcon, Photo } from '@/components/photo';
import { Back, Empty, Loading, MAX_W, Row, Screen, T } from '@/components/ui';
import { awayTimes, range } from '@/lib/format';
import { savedAt } from '@/lib/offline';
import { motionTag } from '@/lib/motion';
import { useChatSeen } from '@/lib/seen';
import { Icon } from '@/components/Icon';
import { useTrip } from '@/lib/trip';
import { useTheme } from '@/theme';

const pointer = Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null;

export default function TripTabs() {
  // fresh: the trip was just planned, so the screen behind it is the plan form; Back skips it.
  const { id, fresh: justPlanned } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const { trip, loading, error, members, messages, me, offlineAt, here } = useTrip();
  const { c } = useTheme();
  const path = usePathname();
  // The chat needs the room, so the photo is shorter there and the ask bar steps aside for the chat's own box.
  const inChat = path.endsWith('/chat');
  // New messages since you last opened the chat (not your own, not private notes to someone else).
  const { seen, mark } = useChatSeen(trip?.id);
  const newest = messages[messages.length - 1]?.created_at ?? '';
  useEffect(() => {
    if (inChat && newest) mark(newest);
  }, [inChat, newest, mark]);
  const fresh = seen === null || inChat ? 0 : messages.filter((m) => m.created_at > seen && m.user_id !== me && m.kind !== 'system').length;

  if (loading) return <Loading label="Opening your trip…" />;
  if (error || !trip)
    return (
      <Screen>
        <Back label="Trips" href="/trips" />
        <Empty icon="alert" title="Can't open this trip" sub={error ?? 'It may have been deleted.'} />
      </Screen>
    );

  const base = `/trip/${id}`;
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.page }}>
      <View style={{ flex: 1, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>
        <Tabs style={{ flex: 1 }}>
          <Photo shareKey={trip.destination ?? trip.title} place={trip.destination ?? trip.title} theme={trip.theme} shade="both" credit="top" motion="settle" style={{ height: inChat ? 172 : 214 }}>
            <View style={{ position: 'absolute', top: 10, left: 14, right: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <GlassIcon
                icon="arrow-left"
                label="Back to trips"
                onPress={() => {
                  if (justPlanned) {
                    if (router.canDismiss()) router.dismissAll();
                    router.navigate('/trips');
                  } else if (router.canGoBack()) router.back();
                  else router.replace('/trips');
                }}
              />
              <Row gap={8}>
                {inChat ? null : <Glass label={fresh ? `Chat · ${fresh > 9 ? '9+' : fresh} new` : 'Chat'} icon="message" strong={!!fresh} onPress={() => router.push(`${base}/chat` as never)} />}
                <Glass label="Invite" icon="user-plus" strong onPress={() => router.push(`${base}/invite`)} />
              </Row>
            </View>
            <View style={{ position: 'absolute', left: 20, right: 20, bottom: 36, gap: 4 }}>
              <T v="display" c="#FFFFFF" lines={inChat ? 1 : 2} style={{ fontSize: inChat ? 25 : trip.title.length > 22 ? 26 : 31, lineHeight: inChat ? 30 : trip.title.length > 22 ? 30 : 36, textShadowColor: 'rgba(0,0,0,0.3)', textShadowRadius: 8 }}>
                {trip.title}
              </T>
              <Row gap={8}>
                <Pressable accessibilityRole="button" accessibilityLabel="Open the group chat" hitSlop={8} onPress={() => router.push(`${base}/chat` as never)} style={pointer}>
                  <Faces people={[...members].sort((a, b) => Number(here.includes(b.user_id)) - Number(here.includes(a.user_id)))} here={here} />
                </Pressable>
                <T v="caption" c="rgba(255,255,255,0.92)" lines={1} style={{ flex: 1 }}>
                  {[
                    here.length ? `${here.length === 1 ? (members.find((m) => m.user_id === here[0])?.name?.split(' ')[0] ?? 'Someone') : `${here.length} people`} here now` : null,
                    // Door to door: an overnight train that leaves the night before counts as part of the trip.
                    (() => {
                      const away = awayTimes(trip.plan, trip.start_date, trip.end_date);
                      return range(away.leave?.date ?? trip.start_date, away.home?.date ?? trip.end_date);
                    })(),
                    trip.travellers > members.length
                      ? `${trip.travellers} going · ${members.length} joined`
                      : `${members.length} ${members.length === 1 ? 'person' : 'people'}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </T>
              </Row>
            </View>
          </Photo>
          <TabList asChild>
            <TopBar active={Math.max(0, TAB_ORDER.indexOf(path.split('/').pop() ?? ''))} count={inChat ? 6 : 5}>
              <TabTrigger name="overview" href={base as never} asChild>
                <TopTab label="Plan" />
              </TabTrigger>
              <TabTrigger name="timeline" href={`${base}/timeline` as never} asChild>
                <TopTab label="Days" />
              </TabTrigger>
              <TabTrigger name="map" href={`${base}/map` as never} asChild>
                <TopTab label="Map" />
              </TabTrigger>
              <TabTrigger name="bookings" href={`${base}/bookings` as never} asChild>
                <TopTab label="Book" />
              </TabTrigger>
              <TabTrigger name="expenses" href={`${base}/expenses` as never} asChild>
                <TopTab label="Money" />
              </TabTrigger>
              {/* The chat opens from the Chat button, the faces and the ask bar; its segment shows only while you're in it. */}
              <TabTrigger name="chat" href={`${base}/chat` as never} asChild>
                <TopTab label="Chat" hide={!inChat} />
              </TabTrigger>
            </TopBar>
          </TabList>
          {offlineAt ? <OfflineBar at={offlineAt} /> : null}
          <TabSlot style={{ flex: 1 }} />
          {inChat || offlineAt ? null : <AskBar tripId={trip.id} hint={HINTS[path.split('/').pop() ?? ''] } />}
        </Tabs>
      </View>
    </SafeAreaView>
  );
}

// What the ask bar suggests on each tab.
const HINTS: Record<string, string> = {
  timeline: 'Change a day: “add a sunset spot on day 2”',
  map: 'Ask about a place: “what’s near our stay?”',
  bookings: 'Ask or change: “find a cheaper stay”',
  expenses: 'Ask: “who still owes for the stay?”',
};

// Tab order, by the last part of the address ("" or the trip id is Plan).
const TAB_ORDER = ['', 'timeline', 'map', 'bookings', 'expenses', 'chat'];

function TopBar({ children, style: _style, active = 0, count = 5, ...rest }: TabListProps & { active?: number; count?: number }) {
  const { c } = useTheme();
  const [w, setW] = useState(0);
  // One white pill slides under the selected tab (springs on the web).
  const seg = w ? (w - 8 - 2 * (count - 1)) / count : 0;
  return (
    <View {...rest} style={{ marginTop: -24, backgroundColor: c.page, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 14, paddingBottom: 8, paddingHorizontal: 16 }}>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', backgroundColor: c.segTrack, borderRadius: 16, padding: 4, gap: 2 }}>
        {seg ? (
          <View
            pointerEvents="none"
            {...motionTag({ pill: '' })}
            style={[
              { position: 'absolute', top: 4, bottom: 4, left: 4, width: seg, borderRadius: 12, backgroundColor: c.segActive, transform: [{ translateX: active * (seg + 2) }] },
              { boxShadow: '0 1px 2px rgba(15, 27, 46, 0.08), 0 4px 10px rgba(15, 27, 46, 0.06)' } as object,
            ]}
          />
        ) : null}
        {children}
      </View>
    </View>
  );
}

function TopTab({ label, hide, isFocused, ref: _ref, ...props }: TabTriggerSlotProps & { label: string; hide?: boolean }) {
  return (
    <Pressable
      {...props}
      onPress={(e) => transitionPress(e, props.onPress as never, 'fade')}
      accessibilityRole="tab"
      aria-selected={!!isFocused}
      style={({ pressed }) => [
        { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 12 },
        hide && { display: 'none' },
        pointer,
        pressed && !isFocused && { opacity: 0.7 },
      ]}>
      <T v="label" c={isFocused ? 'text' : 'textSecondary'} style={{ fontSize: 13, fontFamily: isFocused ? 'Manrope_700Bold' : 'Manrope_600SemiBold' }}>
        {label}
      </T>
    </Pressable>
  );
}

/** Up to four overlapping initials of the people in the trip; a green dot on anyone who has it open now. */
function Faces({ people, here }: { people: { user_id: string; name: string }[]; here: string[] }) {
  const { c } = useTheme();
  if (!people.length) return null;
  const shown = people.slice(0, 4);
  const more = people.length - shown.length;
  return (
    <View style={{ flexDirection: 'row' }}>
      {shown.map((p, i) => (
        <View key={p.user_id} style={{ width: 24, height: 24, borderRadius: 12, marginLeft: i ? -7 : 0, backgroundColor: c.tag, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.9)', alignItems: 'center', justifyContent: 'center' }}>
          <T v="label" c="tagText" style={{ fontSize: 10.5, lineHeight: 12 }}>
            {(p.name || '?').trim().charAt(0).toUpperCase() || '?'}
          </T>
          {here.includes(p.user_id) ? <View accessibilityLabel={`${p.name} is here now`} style={{ position: 'absolute', right: -2, bottom: -2, width: 9, height: 9, borderRadius: 5, backgroundColor: '#3CCB7F', borderWidth: 1.5, borderColor: '#FFFFFF' }} /> : null}
        </View>
      ))}
      {more > 0 ? (
        <View style={{ width: 24, height: 24, borderRadius: 12, marginLeft: -7, backgroundColor: c.hero, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.9)', alignItems: 'center', justifyContent: 'center' }}>
          <T v="label" c="#FFFFFF" style={{ fontSize: 10, lineHeight: 12 }}>{`+${more}`}</T>
        </View>
      ) : null}
    </View>
  );
}

/** No signal: say what's showing and that changes wait for signal. */
export function OfflineBar({ at }: { at: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 6, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: c.sunSoft }}>
      <Icon name="wifi" size={15} color={c.sunText} />
      <T v="label" c="sunText" style={{ flex: 1 }}>
        {`No signal. Showing what was saved at ${savedAt(at)}. Changes need signal.`}
      </T>
    </View>
  );
}
