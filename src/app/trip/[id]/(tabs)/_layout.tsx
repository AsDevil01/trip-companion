import { router, useLocalSearchParams } from 'expo-router';
import { TabList, TabListProps, TabSlot, Tabs, TabTrigger, TabTriggerSlotProps } from 'expo-router/ui';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Glass, GlassIcon, Photo } from '@/components/photo';
import { Back, Empty, Loading, MAX_W, Screen, T } from '@/components/ui';
import { range } from '@/lib/format';
import { useTrip } from '@/lib/trip';
import { useTheme } from '@/theme';

const pointer = Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null;

export default function TripTabs() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { trip, loading, error, members } = useTrip();
  const { c, trip: themeOf } = useTheme();

  if (loading) return <Loading label="Opening your trip…" />;
  if (error || !trip)
    return (
      <Screen>
        <Back label="My trips" href="/trips" />
        <Empty icon="alert" title="Can't open this trip" sub={error ?? 'It may have been deleted.'} />
      </Screen>
    );

  const accent = themeOf(trip.theme).accent;
  const base = `/trip/${id}`;
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.page }}>
      <View style={{ flex: 1, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>
        <Tabs style={{ flex: 1 }}>
          <Photo place={trip.destination ?? trip.title} theme={trip.theme} shade="both" credit="top" style={{ height: 158 }}>
            <View style={{ position: 'absolute', top: 10, left: 14, right: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <GlassIcon
                icon="arrow-left"
                label="Back to My trips"
                onPress={() => {
                  if (router.canGoBack()) router.back();
                  else router.replace('/trips');
                }}
              />
              <Glass label="Invite" icon="user-plus" strong onPress={() => router.push(`${base}/invite`)} />
            </View>
            <View style={{ position: 'absolute', left: 20, right: 20, bottom: 12, gap: 2 }}>
              <T v="display" c="#FFFFFF" lines={1} style={{ textShadowColor: 'rgba(0,0,0,0.3)', textShadowRadius: 6 }}>
                {trip.title}
              </T>
              <T v="caption" c="rgba(255,255,255,0.9)">
                {[
                  range(trip.start_date, trip.end_date),
                  trip.travellers > members.length
                    ? `${trip.travellers} travellers · ${members.length} joined`
                    : `${members.length} ${members.length === 1 ? 'person' : 'people'}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </T>
            </View>
          </Photo>
          <TabList asChild>
            <TopBar>
              <TabTrigger name="overview" href={base as never} asChild>
                <TopTab label="Overview" accent={accent} />
              </TabTrigger>
              <TabTrigger name="timeline" href={`${base}/timeline` as never} asChild>
                <TopTab label="Timeline" accent={accent} />
              </TabTrigger>
              <TabTrigger name="bookings" href={`${base}/bookings` as never} asChild>
                <TopTab label="Bookings" accent={accent} />
              </TabTrigger>
              <TabTrigger name="expenses" href={`${base}/expenses` as never} asChild>
                <TopTab label="Expenses" accent={accent} />
              </TabTrigger>
              <TabTrigger name="chat" href={`${base}/chat` as never} asChild>
                <TopTab label="Chat" accent={accent} />
              </TabTrigger>
            </TopBar>
          </TabList>
          <TabSlot style={{ flex: 1 }} />
        </Tabs>
      </View>
    </SafeAreaView>
  );
}

function TopBar({ children, style, ...rest }: TabListProps) {
  const { c } = useTheme();
  return (
    <View {...rest} style={{ borderBottomWidth: 1, borderBottomColor: c.border, marginTop: 4 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 16 }}>
        {children}
      </ScrollView>
    </View>
  );
}

function TopTab({ label, accent, isFocused, ref: _ref, ...props }: TabTriggerSlotProps & { label: string; accent: string }) {
  return (
    <Pressable {...props} accessibilityRole="tab" aria-selected={!!isFocused} style={[{ paddingTop: 10, paddingBottom: 10, borderBottomWidth: 2, borderBottomColor: isFocused ? accent : 'transparent', marginBottom: -1 }, pointer]}>
      <T v="label" c={isFocused ? 'text' : 'textSecondary'}>
        {label}
      </T>
    </Pressable>
  );
}
