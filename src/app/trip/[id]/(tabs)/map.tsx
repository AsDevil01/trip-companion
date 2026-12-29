// The map fills the screen. Each stop is a pin with its photo, joined by the roads between them; the cards along the
// bottom and the pins move together. "3D" leans the map and stands the hills up.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import { Icon } from '@/components/Icon';
import { ICONS } from '@/components/icons';
import { Photo } from '@/components/photo';
import { useTripGeo } from '@/components/TripExtras';
import { Empty, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { itemIcon } from '@/lib/bookingMeta';
import { shortDay } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useHeadRoom } from '@/lib/head';
import { useReduceMotion } from '@/lib/motion';
import { mapsSearch } from '@/lib/partners';
import { sightPlace, smallPhoto, usePhotos } from '@/lib/photos';
import { stopPoints } from '@/lib/route';
import { useTrip } from '@/lib/trip';
import { loadMapLibre, tripMap, type Pin, type Road, type TripMapHandle } from '@/lib/tripMap';
import type { MapPoint } from '@/lib/extras';
import type { PlanItem } from '@/lib/types';
import { whereIs } from '@/lib/world/where';
import { useTheme } from '@/theme';
import { dayColour, pages } from '@/theme/pages';

const web = Platform.OS === 'web';
const pointer: ViewStyle = web ? ({ cursor: 'pointer' } as ViewStyle) : {};
const lift = (dark: boolean) => ({ boxShadow: dark ? '0 1px 0 rgba(0,0,0,.6), 0 4px 14px rgba(0,0,0,.45)' : '0 1px 0 rgba(18,36,74,.28), 0 4px 14px rgba(18,36,74,.2)' }) as ViewStyle;
const GAP = 10;
const RAIL = 100;

type Stop = { id: string; day: number; item: PlanItem; point: MapPoint | null; photo: string | null };
type Scroller = { scrollTo: (o: { x: number; animated?: boolean }) => void };

export default function TripMapTab() {
  const { trip } = useTrip();
  const { c, dark } = useTheme();
  const { tight } = useHeadRoom();
  const calm = useReduceMotion();
  const { width } = useWindowDimensions();
  const { day: asked, at: askedAt } = useLocalSearchParams<{ day?: string; at?: string }>();
  const geo = useTripGeo(trip?.id, trip?.updated_at);
  const [own, setOwn] = useState<{ at?: string; day: number | null } | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [lean, setLean] = useState(false);
  const [map, setMap] = useState<TripMapHandle | null>(null);
  const [failed, setFailed] = useState(false);
  const [wide, setWide] = useState(0);
  const box = useRef<unknown>(null);
  const rail = useRef<Scroller | null>(null);
  const pick = useRef<(id: string, from: 'pin' | 'card') => void>(() => {});
  const still = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const day = own && own.at === askedAt ? own.day : Number(asked) || null;
  const where = trip?.destination ?? trip?.title ?? '';
  const days = useMemo(() => trip?.plan?.days ?? [], [trip?.plan]);
  const home = useMemo(() => whereIs(where, trip?.theme).at, [where, trip?.theme]);

  // Every stop with a place, matched to its spot on the map when it has one.
  const all: Omit<Stop, 'photo'>[] = useMemo(
    () =>
      days.flatMap((d, i) => {
        const pts = stopPoints(d.items, (geo?.points ?? []).filter((p) => p.day === i + 1));
        return d.items
          .map((item, k) => ({ id: `${i + 1}-${k}`, day: i + 1, item, point: pts[k] }))
          .filter((s) => s.point || (s.item.kind !== 'travel' && s.item.kind !== 'free' && s.item.place));
      }),
    [days, geo],
  );
  const names = useMemo(() => Array.from(new Set(all.map((s) => photoName(s.item)).filter((x): x is string => !!x))), [all]);
  const photos = usePhotos(names, where);
  const stops: Stop[] = useMemo(() => all.filter((s) => !day || s.day === day).map((s) => ({ ...s, photo: photos.get(photoName(s.item) ?? '')?.url ?? null })), [all, day, photos]);
  // Two stops at one spot (breakfast and dinner at the stay) share a pin.
  const pins: Pin[] = useMemo(() => {
    const seen = new Set<string>();
    return stops.flatMap((s) => {
      if (!s.point) return [];
      const at = `${s.point.lat.toFixed(4)},${s.point.lon.toFixed(4)}`;
      if (seen.has(at)) return [];
      seen.add(at);
      return [{ id: s.id, lat: s.point.lat, lon: s.point.lon, name: s.item.place?.split(',')[0] || s.item.title, colour: dayColour(s.day), photo: s.photo ? smallPhoto(s.photo) : null, icon: (ICONS as unknown as Record<string, string[]>)[itemIcon[s.item.kind] ?? 'map-pin'] }];
    });
  }, [stops]);
  const pinOf = (id: string | null) => {
    const s = stops.find((x) => x.id === id);
    if (!s?.point) return null;
    return pins.find((p) => Math.abs(p.lat - s.point!.lat) < 5e-5 && Math.abs(p.lon - s.point!.lon) < 5e-5)?.id ?? null;
  };
  const roads: Road[] = useMemo(() => {
    const shown = Array.from(new Set(stops.map((s) => s.day)));
    return shown.flatMap((n) => {
      const spots = stops.filter((s) => s.day === n && s.point).map((s) => s.point!);
      const legs = (geo?.roads ?? []).filter((r) => r.day === n && r.line.length > 1);
      return spots.slice(1).flatMap((b, i) => {
        const a = spots[i];
        if (Math.abs(a.lat - b.lat) < 2e-4 && Math.abs(a.lon - b.lon) < 2e-4) return [];
        const real = legs.find((r) => near(r.from, a) && near(r.to, b));
        return [{ colour: dayColour(n), real: !!real, line: real?.line ?? ([[a.lon, a.lat], [b.lon, b.lat]] as [number, number][]) }];
      });
    });
  }, [stops, geo]);

  const card = Math.min(330, Math.round((wide || Math.min(width, 620)) * 0.8));
  const side = Math.max(16, ((wide || width) - card) / 2);
  const cur = stops.find((s) => s.id === sel) ?? stops[0] ?? null;

  // The map is made once for each look (light or dark), then told what changed.
  useEffect(() => {
    if (!web) return;
    let gone = false;
    let made: TripMapHandle | null = null;
    loadMapLibre()
      .then((ml) => {
        const el = box.current as HTMLElement | null;
        if (gone || !el) return;
        made = tripMap(ml, el, { centre: home, zoom: 10, dark, calm, pad: { top: 64, bottom: RAIL + 30, left: 34, right: 34 }, onPick: (id) => pick.current(id, 'pin') });
        setMap(made);
      })
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
      made?.destroy();
      setMap(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dark]);

  const fitKey = pins.map((p) => `${p.lat},${p.lon}`).join('|');
  const fitted = useRef('');
  useEffect(() => {
    if (!map) return;
    const again = fitted.current !== `${fitKey}${dark}`;
    map.pins(pins, again);
    if (again) map.select(pinOf(cur?.id ?? null), false);
    fitted.current = `${fitKey}${dark}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, pins, fitKey, dark]);
  useEffect(() => map?.roads(roads), [map, roads]);

  useEffect(() => {
    pick.current = (id, from) => {
      if (from === 'pin') haptic.select();
      setSel(id);
      map?.select(pinOf(id));
      const i = stops.findIndex((s) => s.id === id);
      if (from === 'pin' && i >= 0) rail.current?.scrollTo({ x: i * (card + GAP), animated: !calm });
      track('map_place_picked', { from });
    };
  });

  if (!trip) return null;
  if (!days.length)
    return (
      <View style={{ flex: 1, paddingTop: tight, backgroundColor: c.page }}>
        <Empty icon="map-pin" title="Nothing on the map yet" sub="Once the plan has days, every place shows up here." />
      </View>
    );

  const show = (d: number | null) => {
    setOwn({ at: askedAt, day: d });
    setSel(null);
    rail.current?.scrollTo({ x: 0, animated: false });
    track('map_day', { day: d ?? 0 });
  };
  // When the cards come to rest, the one in the middle is the one on the map.
  const slid = (x: number) => {
    clearTimeout(still.current);
    still.current = setTimeout(() => {
      const s = stops[Math.min(stops.length - 1, Math.max(0, Math.round(x / (card + GAP))))];
      if (s && s.id !== cur?.id) pick.current(s.id, 'card');
    }, 110);
  };

  const cards = stops.map((s) => (
    <StopCard key={s.id} s={s} date={days[s.day - 1]?.date} width={web ? card : undefined} on={s.id === cur?.id} finding={!geo} where={where} onPress={() => pick.current(s.id, 'pin')} onOpen={() => router.navigate(`/trip/${trip.id}/timeline?day=${s.day}&at=${Date.now()}` as never)} />
  ));
  if (!web)
    return (
      <ScrollView style={{ backgroundColor: c.page }} contentContainerStyle={{ padding: 16, gap: GAP }}>
        {cards}
      </ScrollView>
    );

  return (
    <View style={{ flex: 1, paddingTop: tight, backgroundColor: pages[dark ? 'dark' : 'light'].map.bg }} onLayout={(e) => setWide(e.nativeEvent.layout.width)}>
      <View style={{ flex: 1, overflow: 'hidden' }}>
        <View ref={box as never} accessibilityLabel="Map of the trip's places" style={StyleSheet.absoluteFill} />
        {failed ? (
          <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', padding: 40, paddingBottom: 160 }]}>
            <T center>The map couldn’t load right now. The stops below still open in Google Maps.</T>
          </View>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ position: 'absolute', top: 0, left: 0, right: 0, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 14 }}>
          <DayChip label="All days" on={day === null} onPress={() => show(null)} dark={dark} />
          {days.map((d, i) => (
            <DayChip key={i} label={shortDay(d.date) || `Day ${i + 1}`} name={`Day ${i + 1}`} colour={dayColour(i + 1)} on={day === i + 1} onPress={() => show(i + 1)} dark={dark} />
          ))}
        </ScrollView>

        {map ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={lean ? 'Flat map' : '3D map'}
            aria-pressed={lean}
            onPress={() => {
              setLean(!lean);
              map.tilt(!lean);
              track('map_tilted', { on: !lean });
            }}
            style={({ pressed }) => [{ position: 'absolute', right: 14, bottom: RAIL + 28, width: 48, height: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: lean ? c.selected : c.card, transform: [{ translateY: pressed ? 1 : 0 }] }, lift(dark), pointer]}>
            <T v="display" c={lean ? 'onSelected' : 'text'} style={{ fontSize: 19, lineHeight: 22 }}>
              3D
            </T>
          </Pressable>
        ) : null}

        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 14 }}>
          {stops.length ? (
            <ScrollView
              ref={rail as never}
              horizontal
              showsHorizontalScrollIndicator={false}
              scrollEventThrottle={32}
              onScroll={(e) => slid(e.nativeEvent.contentOffset.x)}
              style={{ flexGrow: 0, ...({ scrollSnapType: 'x mandatory' } as object) }}
              contentContainerStyle={{ gap: GAP, paddingHorizontal: side, paddingVertical: 6 }}>
              {cards}
            </ScrollView>
          ) : (
            <View style={[{ alignSelf: 'center', backgroundColor: c.card, borderRadius: 10, paddingVertical: 14, paddingHorizontal: 18 }, lift(dark)]}>
              <T>No places to show for this day.</T>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

const near = (a: [number, number], b: { lat: number; lon: number }) => Math.abs(a[0] - b.lat) < 2e-4 && Math.abs(a[1] - b.lon) < 2e-4;

/** What to look for a photo of: sights and things done at a named place. */
const photoName = (it: PlanItem): string | null => (it.kind === 'sight' || (it.kind === 'activity' && it.place) ? sightPlace(it) : null);

function DayChip({ label, name, colour, on, onPress, dark }: { label: string; name?: string; colour?: string; on: boolean; onPress: () => void; dark: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name ? `${name}, ${label}` : label}
      aria-pressed={on}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={({ pressed }) => [{ height: 38, paddingHorizontal: 13, borderRadius: 9, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: on ? (colour ?? c.selected) : c.card, transform: [{ translateY: pressed ? 1 : 0 }] }, lift(dark), pointer]}>
      {colour && !on ? <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: colour }} /> : null}
      <T v="label" c={on ? (colour ? '#FFFFFF' : 'onSelected') : 'text'} style={{ fontSize: 15, lineHeight: 19 }}>
        {label}
      </T>
    </Pressable>
  );
}

function StopCard({ s, date, width, on, finding, where, onPress, onOpen }: { s: Stop; date?: string; width?: number; on: boolean; finding: boolean; where: string; onPress: () => void; onOpen: () => void }) {
  const { c, dark } = useTheme();
  const name = s.item.place || s.item.title;
  const colour = dayColour(s.day);
  return (
    <View style={[{ width, height: RAIL, flexDirection: 'row', backgroundColor: c.card, borderRadius: 10, overflow: 'hidden', ...({ scrollSnapAlign: 'center', scrollSnapStop: 'always' } as object) }, lift(dark)]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${s.item.title}, day ${s.day}${s.point ? ', show on map' : ''}`} aria-pressed={on} onPress={s.point ? onPress : onOpen} style={({ pressed }) => [{ flex: 1, flexDirection: 'row' }, pointer, pressed && { opacity: 0.8 }]}>
        <View style={{ width: 84, backgroundColor: colour, alignItems: 'center', justifyContent: 'center' }}>
          {s.photo ? <Photo uri={smallPhoto(s.photo, 330)} style={StyleSheet.absoluteFill} /> : <Icon name={itemIcon[s.item.kind] ?? 'map-pin'} size={30} color="#FFFFFF" strokeWidth={1.7} />}
          <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 5, backgroundColor: colour }} />
        </View>
        <View style={{ flex: 1, minWidth: 0, paddingLeft: 13, paddingRight: 4, justifyContent: 'center' }}>
          <T v="caption" c="textSecondary" lines={1}>
            {[shortDay(date), s.item.time].filter(Boolean).join(', ')}
          </T>
          <T v="bodyStrong" lines={2} style={{ fontSize: 17, lineHeight: 21 }}>
            {s.item.title}
          </T>
          {!s.point || !s.point.exact ? (
            <T v="caption" c="textSecondary" lines={1}>
              {s.point ? 'Roughly here' : finding ? 'Finding it…' : 'Not on the map'}
            </T>
          ) : null}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`Directions to ${name}`}
        onPress={() => {
          track('map_directions');
          Linking.openURL(mapsSearch(`${name}, ${where}`));
        }}
        style={({ pressed }) => [{ width: 58, alignItems: 'center', justifyContent: 'center' }, pointer, pressed && { opacity: 0.6 }]}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.tag, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="route" size={19} color={c.tagText} />
        </View>
      </Pressable>
    </View>
  );
}
