import { router, useLocalSearchParams, usePathname } from 'expo-router';
import { TabList, TabSlot, Tabs, TabTrigger } from 'expo-router/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AskBar } from '@/components/AskBar';
import { Icon } from '@/components/Icon';
import { headHeights, PageTab, PageTabs, TripHead, TripPoster, useGround } from '@/components/TripHead';
import { Back, Button, Empty, Loading, Screen, T } from '@/components/ui';
import { HeadRoomContext, type Page } from '@/lib/head';
import { isOffline, savedAt } from '@/lib/offline';
import { whereIs } from '@/lib/world/where';
import { useChatSeen } from '@/lib/seen';
import { useTrip } from '@/lib/trip';
import { useTheme } from '@/theme';
import { pages } from '@/theme/pages';

const web = Platform.OS === 'web';

export default function TripTabs() {
  // fresh: the trip was just planned, so the screen behind it is the plan form; Back skips it.
  const { id, fresh: justPlanned } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const { trip, loading, error, members, bookings, messages, me, offlineAt, here, refresh } = useTrip();
  const [trying, setTrying] = useState(false);
  const { c, dark } = useTheme();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const wide = web && width >= 1000;
  // The chat needs the room, so the header stays folded there and the ask bar steps aside for the chat's own box.
  const inChat = path.endsWith('/chat');
  // New messages since you last opened the chat (not your own, not private notes to someone else).
  const { seen, mark } = useChatSeen(trip?.id);
  const newest = messages.filter((m) => !m.pending).pop()?.created_at ?? '';
  useEffect(() => {
    if (inChat && newest) mark(newest);
  }, [inChat, newest, mark]);
  const fresh = seen === null || inChat ? 0 : messages.filter((m) => m.created_at > seen && m.user_id !== me && m.kind !== 'system').length;
  const host = useRef<unknown>(null);
  // Before there is a plan, the trip is only its people and a chat (see components/Gather.tsx).
  const open = !!trip && !trip.plan;
  const place = trip?.destination ?? (open ? 'Somewhere good' : (trip?.title ?? ''));
  const at = useMemo(() => whereIs(place, trip?.theme).at, [place, trip?.theme]);
  const ground = useGround(at);
  // Days changes colour with the hour, so it says which one it opens on; the rest have one page colour each.
  const [sky, setSky] = useState<Page | null>(null);
  const rooms = useMemo(() => ({ ...(web && !wide ? headHeights(insets.top) : { room: 0, tight: 0, max: wide ? 620 : undefined }), setPage: setSky }), [wide, insets.top]);

  if (loading) return <Loading label="Opening your trip…" />;
  if (error || !trip) {
    const lost = isOffline({ message: error ?? '' });
    return (
      <Screen>
        <Back label="Trips" href="/trips" />
        <Empty
          icon={lost ? 'wifi' : 'alert'}
          title="Can't open this trip"
          sub={error ?? 'It may have been deleted.'}
          action={
            lost ? (
              <Button
                label="Try again"
                icon="refresh"
                loading={trying}
                onPress={() => {
                  setTrying(true);
                  refresh().finally(() => setTrying(false));
                }}
              />
            ) : undefined
          }
        />
      </Screen>
    );
  }

  const base = `/trip/${id}`;
  const poster = Math.min(660, Math.round(width * 0.42));
  const last = path.split('/').pop() ?? '';
  const back = () => {
    if (justPlanned) {
      if (router.canDismiss()) router.dismissAll();
      router.navigate('/trips');
    } else if (router.canGoBack()) router.back();
    else router.replace('/trips');
  };
  const page: Page | undefined = last === 'timeline' ? (sky ?? undefined) : pages[dark ? 'dark' : 'light'][last];
  // The router finds the tabs by looking at the children of <Tabs> itself, so each TabList below sits right inside it.
  const tabs = (
    <>
      <TabTrigger name="overview" href={base as never} asChild>
        <PageTab label={open ? 'Who’s in' : 'Plan'} />
      </TabTrigger>
      <TabTrigger name="timeline" href={`${base}/timeline` as never} asChild>
        <PageTab label="Days" ink={page?.ink} hide={open} />
      </TabTrigger>
      <TabTrigger name="map" href={`${base}/map` as never} asChild>
        <PageTab label="Map" ink={page?.ink} hide={open} />
      </TabTrigger>
      <TabTrigger name="bookings" href={`${base}/bookings` as never} asChild>
        <PageTab label="Book" ink={page?.ink} hide={open} />
      </TabTrigger>
      <TabTrigger name="expenses" href={`${base}/expenses` as never} asChild>
        <PageTab label="Money" ink={page?.ink} hide={open} />
      </TabTrigger>
      {/* The chat opens from the Chat button, the faces and the ask bar; its tab shows only while you're in it. */}
      <TabTrigger name="chat" href={`${base}/chat` as never} asChild>
        <PageTab label="Chat" hide={!inChat && !open} />
      </TabTrigger>
    </>
  );
  const row = open ? { active: inChat ? 1 : 0, count: 2, ground, page } : { active: Math.max(0, TAB_ORDER.indexOf(last)), count: inChat ? 6 : 5, ground, page };
  const head = { trip, members, bookings, here, fresh, inChat, onBack: back };
  const foot = offlineAt ? <OfflineBar at={offlineAt} /> : inChat ? null : <AskBar tripId={trip.id} hint={open ? 'Ask: “where is good in January?”' : HINTS[last]} />;

  return (
    <HeadRoomContext.Provider value={rooms}>
      <View ref={host as never} style={{ flex: 1, backgroundColor: c.page }}>
        <Tabs style={{ flex: 1, paddingLeft: wide ? poster : 0 }}>
          {wide ? <TripPoster {...head} height={height} width={poster} /> : null}
          {wide ? (
            <TabList asChild>
              <PageTabs {...row} wide>
                {tabs}
              </PageTabs>
            </TabList>
          ) : web ? null : (
            <TabList asChild>
              <TripHead {...head} slim={TAB_ORDER.indexOf(last) > 0} row={row} host={host} path={path}>
                {tabs}
              </TripHead>
            </TabList>
          )}
          <TabSlot style={{ flex: 1 }} />
          {foot}
          {web && !wide ? (
            <TabList asChild>
              <TripHead {...head} slim={TAB_ORDER.indexOf(last) > 0} row={row} host={host} path={path}>
                {tabs}
              </TripHead>
            </TabList>
          ) : null}
        </Tabs>
      </View>
    </HeadRoomContext.Provider>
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

/** No signal: say what's showing and that changes wait for signal. */
function OfflineBar({ at }: { at: string }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 12, paddingBottom: 12 + insets.bottom, paddingHorizontal: 20, backgroundColor: c.sunSoft }}>
      <Icon name="wifi" size={16} color={c.sunText} />
      <T v="label" c="sunText" style={{ flex: 1 }}>
        {`No signal. Showing what was saved at ${savedAt(at)}. Changes need signal.`}
      </T>
    </View>
  );
}
