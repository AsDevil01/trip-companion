// The whole trip on one map, with a card for each place underneath. Pick a day to see just its stops;
// tap a card to centre it on the map, or get directions in Google Maps.
import { useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { useTripGeo } from '@/components/TripExtras';
import { DAY_COLOURS, TripMap } from '@/components/TripMap';
import { Chip, Empty, Row, Screen, Skeleton, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import type { MapPoint } from '@/lib/extras';
import { haptic } from '@/lib/haptics';
import { mapsSearch } from '@/lib/partners';
import { dayRouteUrl, stopPoints } from '@/lib/route';
import { useTrip } from '@/lib/trip';
import type { PlanItem } from '@/lib/types';
import { useTheme } from '@/theme';

type Stop = { day: number; item: PlanItem; point: MapPoint | null };

export default function TripMapTab() {
  const { trip } = useTrip();
  const { c } = useTheme();
  const { height } = useWindowDimensions();
  const geo = useTripGeo(trip?.id, trip?.updated_at);
  // Until the spots come back (or are still being looked up), say so instead of "0 on the map".
  const finding = !geo;
  const [day, setDay] = useState<number | null>(null);
  const [focus, setFocus] = useState<MapPoint | null>(null);
  if (!trip) return null;
  const days = trip.plan?.days ?? [];
  const where = trip.destination ?? trip.title;

  // Every stop with a place, matched to its spot on the map when it has one.
  const stops: Stop[] = days.flatMap((d, i) => {
    const pts = stopPoints(d.items, (geo?.points ?? []).filter((p) => p.day === i + 1));
    return d.items.map((item, k) => ({ day: i + 1, item, point: pts[k] })).filter((s) => s.point || (s.item.kind !== 'travel' && s.item.kind !== 'free' && s.item.place));
  });
  const shown = day ? stops.filter((s) => s.day === day) : stops;
  const onMap = shown.filter((s) => s.point).length;
  const route = day ? dayRouteUrl(days[day - 1]?.items ?? [], where) : null;
  const mapH = Math.round(Math.min(440, Math.max(240, height * 0.42)));
  const web = Platform.OS === 'web';

  const pick = (s: Stop) => {
    haptic.select();
    if (s.point) setFocus({ ...s.point });
    track('map_place_picked', { day: s.day });
  };

  if (!days.length) return <Empty icon="map-pin" title="Nothing on the map yet" sub="Once the plan has days, every place shows up here." />;

  return (
    <Screen edges={[]} contentStyle={{ gap: 12 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ flexGrow: 0, marginHorizontal: -20 }}>
        <View style={{ width: 12 }} />
        <Chip label="All days" selected={day === null} onPress={() => (setDay(null), setFocus(null))} />
        {days.map((d, i) => (
          <Chip key={i} label={`Day ${i + 1}`} selected={day === i + 1} onPress={() => (setDay(i + 1), setFocus(null))} />
        ))}
        <View style={{ width: 12 }} />
      </ScrollView>

      {web ? (
        geo?.centre && geo.points.length ? (
          <TripMap points={geo.points} centre={geo.centre} day={day} height={mapH} focus={focus} onPick={(p) => setFocus({ ...p })} />
        ) : (
          <View style={{ height: mapH, borderRadius: 10, backgroundColor: c.sunken, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
            {geo ? (
              <T v="caption" c="textSecondary">
                {`Finding ${where}'s places on the map…`}
              </T>
            ) : (
              <>
                <Skeleton w="50%" />
                <Skeleton w="35%" />
              </>
            )}
          </View>
        )
      ) : null}

      <Row between>
        <T v="label" c="textSecondary">
          {shown.length ? `${shown.length} ${shown.length === 1 ? 'place' : 'places'}${web && onMap < shown.length ? (finding ? ' · finding them on the map…' : ` · ${onMap} on the map`) : ''}` : 'No places for this day'}
        </T>
        {route ? (
          <Pressable accessibilityRole="link" hitSlop={8} onPress={() => (track('map_day_route'), Linking.openURL(route))}>
            <Row gap={4}>
              <Icon name="route" size={14} color={c.link} />
              <T v="label" c="link">
                Day route in Google Maps
              </T>
            </Row>
          </Pressable>
        ) : null}
      </Row>

      {shown.map((s, i) => {
        const on = !!focus && !!s.point && focus.lat === s.point.lat && focus.lon === s.point.lon;
        const name = s.item.place || s.item.title;
        return (
          <Pressable
            key={`${s.day}-${i}`}
            accessibilityRole="button"
            accessibilityLabel={`${s.item.title}, day ${s.day}${s.point ? ', show on map' : ''}`}
            onPress={() => pick(s)}
            style={({ pressed }) => [
              { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: c.card, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 14, boxShadow: c.cardShadow } as object,
              on && { borderWidth: 1.5, borderColor: c.accentBorder },
              pressed && { opacity: 0.9 },
              web ? ({ cursor: 'pointer' } as object) : null,
            ]}>
            <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: DAY_COLOURS[(s.day - 1) % DAY_COLOURS.length], alignItems: 'center', justifyContent: 'center' }}>
              <T v="label" c="#FFFFFF">
                {String(s.day)}
              </T>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T v="bodyStrong" lines={1}>
                {s.item.title}
              </T>
              <T v="caption" c="textSecondary" lines={1}>
                {[s.item.time, s.item.place && s.item.place !== s.item.title ? s.item.place : null, s.point ? (s.point.exact ? null : 'approximate spot') : web && !finding ? 'not on the map yet' : null].filter(Boolean).join(' · ')}
              </T>
            </View>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`Directions to ${name}`}
              hitSlop={8}
              onPress={() => {
                track('map_directions');
                Linking.openURL(mapsSearch(`${name}, ${where}`));
              }}
              style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.tag, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="route" size={17} color={c.tagText} />
            </Pressable>
          </Pressable>
        );
      })}
    </Screen>
  );
}
