// Overview pieces: the trip map, the weather for the trip dates, and the packing / calendar / poll shortcuts.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, View } from 'react-native';

import { Icon3D, type Icon3DName } from '@/components/Icon3D';
import { Icon } from '@/components/Icon';
import { DAY_COLOURS, TripMap } from '@/components/TripMap';
import { Card, Row, SectionTitle, T, useToast } from '@/components/ui';
import { track } from '@/lib/analytics';
import { downloadCalendar, type TripGeo, tripGeo, type TripWeather, tripWeather, weatherLabel } from '@/lib/extras';
import { shortDay } from '@/lib/format';
import type { Trip } from '@/lib/types';
import { useTheme } from '@/theme';

/** Where the trip's places are; asks again a little later while some are still being looked up. */
export function useTripGeo(tripId?: string, planKey?: string) {
  const [geo, setGeo] = useState<TripGeo | null>(null);
  useEffect(() => {
    if (!tripId) return;
    let gone = false;
    let tries = 0;
    const load = (fresh: boolean) =>
      tripGeo(tripId, fresh)
        .then((g) => {
          if (gone) return;
          setGeo(g);
          if (g.pending > 0 && tries++ < 3) setTimeout(() => load(true), 4000);
        })
        .catch(() => {});
    load(!!planKey);
    return () => {
      gone = true;
    };
  }, [tripId, planKey]);
  return geo;
}

export function MapCard({ trip, geo, bare }: { trip: Trip; geo: TripGeo | null; bare?: boolean }) {
  if (Platform.OS !== 'web' || !geo?.centre || geo.points.length === 0) return null;
  const days = Array.from(new Set(geo.points.map((p) => p.day))).sort((a, b) => a - b);
  const exact = geo.points.filter((p) => p.exact).length;
  return (
    <>
      {bare ? null : <SectionTitle>Map</SectionTitle>}
      <TripMap points={geo.points} centre={geo.centre} height={230} onPick={() => router.push(`/trip/${trip.id}/map` as never)} />
      <Row gap={10} wrap>
        {days.map((d) => (
          <Row key={d} gap={5}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: DAY_COLOURS[(d - 1) % DAY_COLOURS.length] }} />
            <T v="label" c="textSecondary">
              {`Day ${d}`}
            </T>
          </Row>
        ))}
        <T v="label" c="textSecondary" style={{ marginLeft: 'auto' }}>
          {exact === geo.points.length ? 'Exact spots' : exact ? `${exact} of ${geo.points.length} spots exact, the rest approximate` : 'Spots are approximate'}
        </T>
      </Row>
      {exact ? (
        <Row gap={4}>
          <T v="label" c="mute">
            Spots from OpenStreetMap data ·
          </T>
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL('https://www.geoapify.com/')}>
            <T v="label" c="link">
              Powered by Geoapify
            </T>
          </Pressable>
        </Row>
      ) : null}
    </>
  );
}

export function WeatherCard({ trip, geo }: { trip: Trip; geo: TripGeo | null }) {
  const { c } = useTheme();
  const [w, setW] = useState<TripWeather | null | undefined>(undefined);
  const lat = geo?.centre?.lat;
  const lon = geo?.centre?.lon;
  useEffect(() => {
    if (lat == null || lon == null || !trip.start_date || !trip.end_date) return;
    tripWeather(lat, lon, trip.start_date, trip.end_date).then(setW);
  }, [lat, lon, trip.start_date, trip.end_date]);
  if (!w?.days.length) return null;
  const rainy = w.days.filter((d) => d.rain >= 2).length;
  return (
    <Card gap={8}>
      <Row between>
        <Row gap={8}>
          <Icon name="cloud" size={16} color={c.textSecondary} />
          <T v="bodyStrong">Weather</T>
        </Row>
        <T v="label" c="textSecondary">
          {w.kind === 'forecast' ? 'Forecast' : 'Same dates last year'}
        </T>
      </Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, flexGrow: 1 }}>
        {w.days.map((d) => {
          const l = weatherLabel(d.code);
          const icon = l.icon === 'sun' ? 'sun' : l.icon === 'rain' || l.icon === 'storm' ? 'rain' : 'cloud';
          return (
            <View key={d.date} accessibilityLabel={`${shortDay(d.date)}: ${l.label}, ${d.max}° high, ${d.min}° low${d.rain ? `, ${d.rain} mm rain` : ''}`} style={{ flexGrow: 1, alignItems: 'center', gap: 4, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 14, backgroundColor: c.tint, minWidth: 74 }}>
              <T v="label" c="textSecondary">
                {shortDay(d.date)}
              </T>
              <Icon name={icon} size={20} color={icon === 'sun' ? c.toBook : icon === 'rain' ? c.link : c.textSecondary} />
              <T v="caption">{`${d.max}° / ${d.min}°`}</T>
              {d.rain >= 1 ? (
                <T v="label" c="link">
                  {`${Math.round(d.rain)} mm`}
                </T>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
      <T v="caption" c="textSecondary">
        {rainy ? `Rain likely on ${rainy} of ${w.days.length} days: pack a rain jacket.` : w.kind === 'forecast' ? 'Looks mostly dry.' : 'Mostly dry on these dates last year.'}
      </T>
    </Card>
  );
}

/** Packing list, add to calendar and a group poll, side by side. */
export function TripTools({ trip, link, canPost, over = false }: { trip: Trip; link: string; canPost: boolean; over?: boolean }) {
  const { c } = useTheme();
  const toast = useToast();
  const tools: { icon: 'checklist' | 'calendar' | 'poll' | 'share'; label: string; pic?: Icon3DName; sub: string; onPress: () => void; hide?: boolean }[] = [
    over
      ? { icon: 'share', pic: 'camera', label: 'Recap', sub: 'Trip picture', hide: !trip.plan, onPress: () => router.push(`/trip/${trip.id}/recap`) }
      : { icon: 'share', pic: 'camera', label: 'Share', sub: 'Plan picture', hide: !trip.plan, onPress: () => router.push(`/trip/${trip.id}/card`) },
    { icon: 'checklist', pic: 'luggage', label: 'Packing', sub: 'Shared list', hide: over, onPress: () => router.push(`/trip/${trip.id}/packing`) },
    {
      icon: 'calendar',
      pic: 'calendar',
      label: 'Calendar',
      sub: 'Google, Apple',
      hide: over || Platform.OS !== 'web' || !trip.start_date,
      onPress: () => {
        if (downloadCalendar(trip, link)) {
          track('calendar_exported');
          toast('Calendar file saved. Open it to add the trip.');
        }
      },
    },
    { icon: 'poll', pic: 'chat', label: 'Vote', sub: 'Ask the group', hide: !canPost, onPress: () => router.push(`/trip/${trip.id}/chat?poll=1` as never) },
  ];
  const shown = tools.filter((t) => !t.hide);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {shown.map((t) => (
        <Pressable
          key={t.label}
          accessibilityRole="button"
          accessibilityLabel={`${t.label}: ${t.sub}`}
          onPress={t.onPress}
          style={({ pressed }) => ({
            flexBasis: shown.length === 1 ? '100%' : '46%',
            flexGrow: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            paddingVertical: 12,
            paddingHorizontal: 12,
            borderRadius: 16,
            backgroundColor: c.card,
            opacity: pressed ? 0.94 : 1,
            transform: [{ scale: pressed ? 0.97 : 1 }],
            ...({ boxShadow: c.cardShadow } as object),
          })}>
          <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.sunken, alignItems: 'center', justifyContent: 'center' }}>
            {t.pic ? <Icon3D name={t.pic} size={30} /> : <Icon name={t.icon} size={18} color={c.tagText} />}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T v="bodyStrong" lines={1}>
              {t.label}
            </T>
            <T v="label" c="textSecondary" lines={1}>
              {t.sub}
            </T>
          </View>
        </Pressable>
      ))}
    </View>
  );
}
