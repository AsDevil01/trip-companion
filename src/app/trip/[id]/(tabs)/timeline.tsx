import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { SightPhoto } from '@/components/photo';
import { useTripGeo } from '@/components/TripExtras';
import { TripMap } from '@/components/TripMap';
import { Button, Col, Empty, Pill, Row, Screen, Sheet, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { itemIcon } from '@/lib/bookingMeta';
import { awayTimes, day, duration, inr, isoDay, shortDay } from '@/lib/format';
import { mapsSearch } from '@/lib/partners';
import { dayRouteUrl, legLabel, stopPoints } from '@/lib/route';
import { useTrip } from '@/lib/trip';
import type { PlanItem } from '@/lib/types';
import { sightPlace } from '@/lib/photos';
import { useTheme } from '@/theme';

export default function Timeline() {
  const { trip, messages } = useTrip();
  const { c } = useTheme();
  const geo = useTripGeo(trip?.id, trip?.updated_at);
  const [showMap, setShowMap] = useState(true);
  const [now] = useState(() => Date.now());
  const days = trip?.plan?.days ?? [];
  const todayIdx = days.findIndex((d) => d.date === isoDay(new Date()));
  const [sel, setSel] = useState(Math.max(0, todayIdx));
  const [item, setItem] = useState<PlanItem | null>(null);
  if (!trip) return null;
  const d = days[sel];
  const where = trip.destination ?? '';
  const dayPoints = (geo?.points ?? []).filter((p) => p.day === sel + 1);
  // What Trip AI changed in the last day, so the timeline can point it out.
  const recent = messages.filter((m) => m.kind === 'action' && m.payload?.status === 'applied' && now - Date.parse(m.created_at) < 86_400_000);
  const changedLines = recent.flatMap((m) => (m.payload?.changes ?? []) as string[]).filter((l) => l.startsWith(`Day ${sel + 1}`) || new RegExp(`Day ${sel + 1}\\b`).test(l));
  const justChanged = (title: string) => changedLines.some((l) => l.toLowerCase().includes(title.toLowerCase()));
  // Overnight journeys leave before the first day or get home after the last; say so on those days.
  const away = awayTimes(trip.plan, trip.start_date, trip.end_date);
  const from = trip.start_city || 'home';
  // Rough distances between stops that are on the map, and Google Maps for the real route.
  const stops = stopPoints(d?.items ?? [], dayPoints);
  const legAfter = (i: number) => {
    const a = stops[i];
    if (!a) return null;
    const next = stops.slice(i + 1).find(Boolean);
    return next ? legLabel(a, next) : null;
  };
  const route = dayRouteUrl(d?.items ?? [], where);

  return (
    <View style={{ flex: 1 }}>
      <Screen edges={[]}>
        {days.length === 0 ? (
          <Empty icon="calendar" title="No days yet" sub="Ask Trip AI to build the day-by-day plan." />
        ) : (
          <>
            <Row gap={8} wrap>
              {days.map((x, i) => {
                const on = i === sel;
                const [wd, dn] = (shortDay(x.date) || `Day ${i + 1}`).split(' ');
                return (
                  <Pressable
                    key={x.date + i}
                    accessibilityRole="button"
                    accessibilityLabel={`Day ${i + 1}, ${shortDay(x.date)}`}
                    aria-pressed={on}
                    onPress={() => setSel(i)}
                    style={({ pressed }) => [
                      { flexGrow: 1, flexBasis: days.length <= 5 ? 0 : 58, minWidth: 58, maxWidth: days.length <= 5 ? undefined : 110, paddingVertical: 9, borderRadius: 16, alignItems: 'center', gap: 0, backgroundColor: on ? c.hero : c.card, borderWidth: 1, borderColor: on ? c.hero : c.border },
                      on ? ({ boxShadow: c.heroShadow } as object) : ({ boxShadow: c.cardShadow } as object),
                      Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
                      pressed && { opacity: 0.85 },
                    ]}>
                    <T v="label" c={on ? 'sun' : 'mute'} style={{ fontSize: 11 }}>
                      {wd ?? ''}
                    </T>
                    <T v="title" c={on ? 'heroText' : 'text'} style={{ fontSize: 22, lineHeight: 26 }}>
                      {dn ?? String(i + 1)}
                    </T>
                    <T v="label" c={on ? 'heroSub' : 'mute'} style={{ fontSize: 10.5, lineHeight: 13 }}>
                      {`Day ${i + 1}`}
                    </T>
                  </Pressable>
                );
              })}
            </Row>
            {d?.label ? (
              <Row between>
                <T v="title" style={{ marginTop: 2, flex: 1, fontSize: 20 }}>
                  {d.label}
                </T>
                {dayPoints.length ? <Button label={showMap ? 'Hide map' : 'Map'} icon="map" kind="ghost" small grow={false} onPress={() => setShowMap((v) => !v)} /> : null}
              </Row>
            ) : null}
            {showMap && dayPoints.length ? <TripMap points={geo!.points} centre={geo!.centre} day={sel + 1} height={190} /> : null}
            {route ? (
              <Pressable
                accessibilityRole="link"
                onPress={() => {
                  track('day_route_opened', { day: sel + 1 });
                  Linking.openURL(route);
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' }}>
                <Icon name="map-pin" size={14} color={c.link} />
                <T v="caption" c="link">
                  {`Route for ${shortDay(d?.date) || `day ${sel + 1}`} in Google Maps`}
                </T>
              </Pressable>
            ) : null}
            {sel === 0 && away.leave ? <AwayNote icon="arrow-right" text={`You leave ${from} ${day(away.leave.date)}, ${away.leave.time}`} sub={away.leave.title} /> : null}
            <Col gap={0}>
              {(d?.items ?? []).map((it, i) => (
                <Pressable
                  key={i}
                  onPress={() => {
                    setItem(it);
                    track('timeline_item_opened', { kind: it.kind });
                  }}
                  accessibilityRole="button"
                  style={{ flexDirection: 'row', gap: 12, paddingVertical: 10 }}>
                  <View style={{ width: 54 }}>
                    <T v="label" c="textSecondary">
                      {it.time}
                    </T>
                  </View>
                  <View style={{ alignItems: 'center' }}>
                    <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.border }}>
                      <Icon name={itemIcon[it.kind] ?? 'map-pin'} size={14} color={c.text} />
                    </View>
                    {i < (d?.items.length ?? 0) - 1 ? <View style={{ width: 1, flex: 1, backgroundColor: c.border, marginTop: 4 }} /> : null}
                  </View>
                  <View style={{ flex: 1, gap: 2, paddingBottom: 6 }}>
                    {justChanged(it.title) ? (
                      <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: c.ai, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                        <Icon name="sparkles" size={11} color={c.aiIcon} />
                        <T v="label" c="aiIcon">
                          Just changed
                        </T>
                      </View>
                    ) : null}
                    <T v="bodyStrong">{it.title}</T>
                    <T v="caption" c="textSecondary">
                      {[it.place, duration(it.duration), it.cost_per_person ? `about ${inr(it.cost_per_person)} each` : null].filter(Boolean).join(' · ')}
                    </T>
                    {it.note ? (
                      <T v="caption" c="textSecondary">
                        {it.note}
                      </T>
                    ) : null}
                    {photoOf(it) ? <SightPhoto place={photoOf(it)!} near={where} height={128} style={{ marginTop: 6 }} /> : null}
                    {legAfter(i) ? (
                      <Row gap={5} style={{ marginTop: 6 }}>
                        <Icon name="arrow-down" size={12} color={c.textSecondary} />
                        <T v="label" c="textSecondary">
                          {`${legAfter(i)} to the next stop`}
                        </T>
                      </Row>
                    ) : null}
                  </View>
                </Pressable>
              ))}
            </Col>
            {sel === days.length - 1 && away.home ? <AwayNote icon="home" text={`Back in ${from} ${day(away.home.date)}, around ${away.home.time}`} sub={away.home.title} /> : null}
          </>
        )}
      </Screen>
      <View style={{ position: 'absolute', right: 20, bottom: 18 }}>
        <Pill label="Ask about this trip" icon="sparkles" dark onPress={() => router.push(`/trip/${trip.id}/chat?ai=1` as never)} />
      </View>

      <Sheet visible={!!item} onClose={() => setItem(null)} title={item?.title}>
        {item ? (
          <Col gap={10}>
            {photoOf(item) ? <SightPhoto place={photoOf(item)!} near={where} height={180} round={14} /> : null}
            <T v="caption" c="textSecondary">
              {[item.time, item.place, duration(item.duration)].filter(Boolean).join(' · ')}
            </T>
            {item.note ? <T v="body">{item.note}</T> : null}
            {item.cost_per_person ? (
              <T v="caption" c="textSecondary">
                {`About ${inr(item.cost_per_person)} each · AI estimate`}
              </T>
            ) : null}
            <Row gap={8}>
              <Button
                label="Open in Maps"
                icon="map-pin"
                kind="secondary"
                onPress={() => {
                  track('maps_opened', { from: 'timeline' });
                  Linking.openURL(mapsSearch(`${item.place || item.title}, ${where}`));
                }}
              />
              <Button
                label="Ask about it"
                icon="sparkles"
                kind="secondary"
                onPress={() => {
                  const q = `Tell me about ${item.title}${item.place ? ` (${item.place})` : ''}: timings, entry, and anything to know.`;
                  setItem(null);
                  router.push({ pathname: '/trip/[id]/chat', params: { id: trip.id, ai: '1', q } } as never);
                }}
              />
            </Row>
          </Col>
        ) : null}
      </Sheet>
    </View>
  );
}

/** A line before the first day or after the last for an overnight journey. */
function AwayNote({ icon, text, sub }: { icon: 'arrow-right' | 'home'; text: string; sub?: string }) {
  const { c } = useTheme();
  return (
    <Row gap={10} style={{ backgroundColor: c.card, borderRadius: 14, borderWidth: 1, borderColor: c.border, paddingVertical: 10, paddingHorizontal: 12 }}>
      <Icon name={icon} size={16} color={c.text} />
      <View style={{ flex: 1, gap: 1 }}>
        <T v="label">{text}</T>
        {sub ? (
          <T v="caption" c="textSecondary" lines={1}>
            {sub}
          </T>
        ) : null}
      </View>
    </Row>
  );
}

/** Sights (and activities at a named place) get a photo. */
function photoOf(it: PlanItem): string | null {
  if (it.kind === 'sight') return sightPlace(it);
  if (it.kind === 'activity' && it.place) return sightPlace(it);
  return null;
}
