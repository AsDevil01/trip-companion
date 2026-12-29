// Days: one day at a time, as one long picture. The page behind the stops is the sky over the place at each hour.
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { type GestureResponderEvent, Linking, Pressable, ScrollView, View, type ViewStyle } from 'react-native';

import { DaySwitch, Hour, NextDay, Scene, Sky, SunLine } from '@/components/DayStory';
import { Icon } from '@/components/Icon';
import { SightPhoto } from '@/components/photo';
import { useTripGeo } from '@/components/TripExtras';
import { Button, Col, Empty, Row, Sheet, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { itemIcon } from '@/lib/bookingMeta';
import type { Tone } from '@/lib/daylight';
import { sunTimes } from '@/lib/daylight';
import { useDayWeather } from '@/lib/extras';
import { day, duration, inr, isoDay } from '@/lib/format';
import { useHeadRoom, usePage } from '@/lib/head';
import { awayTimes } from '@/lib/journey';
import { motionTag, scrollToTop } from '@/lib/motion';
import { mapsSearch } from '@/lib/partners';
import { sightPlace } from '@/lib/photos';
import { placeAt } from '@/lib/places';
import { dayRouteUrl, legMinutes, legText, stopPoints } from '@/lib/route';
import { startsOf, storyOf } from '@/lib/story';
import { clockText, itemMinutes } from '@/lib/today';
import { useTrip } from '@/lib/trip';
import type { PlanItem } from '@/lib/types';
import { stopTitle } from '@/lib/ways';
import { whereIs } from '@/lib/world/where';
import { useTheme } from '@/theme';

const web = typeof document !== 'undefined';
const pointer: ViewStyle = web ? ({ cursor: 'pointer' } as ViewStyle) : {};
/** The browser scrolls the day up and down and leaves the sideways swipe to us, instead of going a page back with it. */
const sideways = web ? ({ touchAction: 'pan-y pinch-zoom' } as unknown as ViewStyle) : null;

export default function Days() {
  const { trip, bookings, messages } = useTrip();
  const { c, dark } = useTheme();
  const { tight, max } = useHeadRoom();
  // Opened on a certain day from elsewhere in the trip; `at` tells one such tap from the next.
  const { day: asked, at: askedAt } = useLocalSearchParams<{ day?: string; at?: string }>();
  const geo = useTripGeo(trip?.id, trip?.updated_at);
  const [now] = useState(() => Date.now());
  const days = useMemo(() => trip?.plan?.days ?? [], [trip?.plan]);
  const todayIdx = days.findIndex((d) => d.date === isoDay(new Date()));
  const [own, setOwn] = useState<{ at?: string; day: number } | null>(null);
  const [turn, setTurn] = useState<'next' | 'back' | null>(null);
  const [item, setItem] = useState<PlanItem | null>(null);
  const top = useRef<unknown>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const wanted = Number(asked) ? Number(asked) - 1 : null;
  const picked = own && own.at === askedAt ? own.day : null;
  const sel = Math.min(Math.max(0, picked ?? wanted ?? todayIdx), Math.max(0, days.length - 1));

  const where = trip?.destination ?? '';
  const w = useMemo(() => whereIs(where, trip?.theme, trip?.title), [where, trip?.theme, trip?.title]);
  const lat = geo?.centre?.lat ?? w.at[0];
  const lon = geo?.centre?.lon ?? w.at[1];
  const place = useMemo(() => ({ id: w.id, at: [lat, lon] as [number, number] }), [w.id, lat, lon]);
  // Without knowing where the place is, the sky is only roughly right, so no clock times for the sun.
  const located = !!geo?.centre || !!placeAt(where);
  const d = days[sel];
  const away = useMemo(() => (trip ? awayTimes(trip, bookings) : { leave: null, home: null }), [trip, bookings]);
  const beats = useMemo(
    () => (d ? storyOf({ date: d.date, items: d.items ?? [], place, dark, leave: sel === 0 ? away.leave : null, home: sel === days.length - 1 ? away.home : null }) : []),
    [d, place, dark, sel, away, days.length],
  );
  const tone0: Tone = beats[0]?.tone ?? { bg: c.page, ink: c.text, sub: c.textSecondary, line: c.hairline, chip: c.card, dark, night: false, up: true };
  const last = beats[beats.length - 1];
  const toneZ: Tone = last?.k === 'set' ? DUSK(last.tone, dark) : (last?.tone ?? tone0);
  usePage(tone0.bg, tone0.ink);
  const weather = useDayWeather(geo?.centre ?? null, trip?.start_date, trip?.end_date, d?.date);

  if (!trip) return null;
  if (!days.length)
    return (
      <View style={{ flex: 1, paddingTop: tight }}>
        <Empty icon="calendar" title="No days yet" sub="Ask Trip AI to build the day-by-day plan." />
      </View>
    );

  const go = (i: number, how: 'tap' | 'swipe' | 'next') => {
    if (i < 0 || i >= days.length || i === sel) return;
    setTurn(i > sel ? 'next' : 'back');
    setOwn({ at: askedAt, day: i });
    scrollToTop(top.current);
    track('day_opened', { day: i + 1, how });
  };
  // A sideways swipe turns the page. The strip of days, and the phone's own swipe back from the edge, are left alone.
  const down = (e: GestureResponderEvent) => {
    const at = finger(e);
    const wide = web ? window.innerWidth : 1000;
    start.current = e.nativeEvent.touches.length === 1 && at.x > 28 && at.x < wide - 28 ? at : null;
  };
  const up = (e: GestureResponderEvent) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    const at = finger(e);
    const dx = at.x - s.x;
    const dy = at.y - s.y;
    if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 2) go(sel + (dx < 0 ? 1 : -1), 'swipe');
  };

  // What Trip AI changed in the last day, so the day can point it out.
  const recent = messages.filter((m) => m.kind === 'action' && m.payload?.status === 'applied' && now - Date.parse(m.created_at) < 86_400_000);
  const changedLines = recent.flatMap((m) => (m.payload?.changes ?? []) as string[]).filter((l) => new RegExp(`Day ${sel + 1}\\b`).test(l));
  const justChanged = (title: string) => changedLines.some((l) => l.toLowerCase().includes(title.toLowerCase()));

  const items = d.items ?? [];
  const dayPoints = (geo?.points ?? []).filter((p) => p.day === sel + 1);
  // Rough distances between stops that are on the map, and Google Maps for the real route.
  const stops = stopPoints(items, dayPoints);
  const legAfter = (i: number) => {
    const next = stops.slice(i + 1).find(Boolean);
    return stops[i] && next ? legMinutes(stops[i]!, next, geo?.roads) : null;
  };
  const route = dayRouteUrl(items, where);
  const sun = sunTimes(place, d.date);
  const firstSight = items.findIndex((it) => photoOf(it));
  const next = days[sel + 1];
  const from = trip.start_city || 'home';
  const starts = startsOf(items);
  // "Sunset at Raja's Seat" at 7 PM, when the sun goes at 6:33: say so while there is time to change it.
  const sunNote = (it: PlanItem, i: number): string | null => {
    if (!located || itemMinutes(it.time) == null) return null;
    if (/sunset/i.test(it.title) && sun.set != null && starts[i] > sun.set - 5) return `The sun sets at ${clockText(sun.set)} that day, so go earlier.`;
    if (/sunrise/i.test(it.title) && sun.rise != null && starts[i] > sun.rise + 10) return `The sun is up at ${clockText(sun.rise)} that day, so go earlier.`;
    return null;
  };

  return (
    <View style={{ flex: 1, backgroundColor: toneZ.bg }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>
        <View ref={top as never} style={{ flexGrow: 1 }}>
          <View style={{ backgroundColor: tone0.bg, paddingTop: tight + 12, paddingBottom: 6 }}>
            <Middle max={max}>
              <DaySwitch days={days} sel={sel} tone={tone0} onPick={(i) => go(i, 'tap')} />
            </Middle>
          </View>
          <View key={sel} {...(turn ? motionTag({ turn }) : {})} style={[{ flexGrow: 1, marginTop: -1 }, sideways]} onTouchStart={down} onTouchEnd={up}>
            <View style={{ backgroundColor: tone0.bg, paddingTop: 10, paddingBottom: 14 }}>
              <Middle max={max}>
                <View style={{ paddingHorizontal: 20, gap: 5 }}>
                  <T v="hero" c={tone0.ink} style={{ fontSize: (d.label ?? '').length > 30 ? 30 : 36, lineHeight: (d.label ?? '').length > 30 ? 33 : 38 }}>
                    {d.label || `Day ${sel + 1}`}
                  </T>
                  {located || weather ? (
                    <T c={tone0.sub} style={{ fontSize: 15, lineHeight: 21 }}>
                      {[weather, located && sun.rise != null && sun.set != null ? `Daylight ${clockText(sun.rise)} to ${clockText(sun.set)}.` : null].filter(Boolean).join(' ')}
                    </T>
                  ) : null}
                </View>
              </Middle>
            </View>

            {beats.map((b, n) => {
              const after = beats[n + 1];
              if (b.k === 'rise' || b.k === 'set') {
                const before = beats[n - 1]?.tone ?? tone0;
                const to = after?.tone ?? b.tone;
                return <SunLine key={b.id} up={b.k === 'rise'} at={b.at} from={before} to={b.k === 'set' && !after ? DUSK(b.tone, dark) : to} />;
              }
              // The colour runs on to the next stop, unless the sun rises or sets between them: that line has its own.
              const to = after && (after.k === 'rise' || after.k === 'set') ? b.tone.bg : (after?.tone.bg ?? b.tone.bg);
              const tone = b.tone;
              if (b.k === 'leave' || b.k === 'home')
                return (
                  <Sky key={b.id} from={tone.bg} to={to} stars={tone.night ? n : undefined} style={{ paddingVertical: 18 }}>
                    <Middle max={max}>
                      <Hour at={(b.k === 'leave' ? b.ride.time : b.ride.inTime) ?? undefined} icon={b.k === 'leave' ? 'route' : 'home'} tone={tone}>
                        <T v="bodyStrong" c={tone.ink} style={{ fontSize: 18, lineHeight: 24 }}>
                          {b.k === 'leave' ? `You leave ${from} ${day(b.ride.date)}` : `Back in ${from} ${day(b.ride.inDate)}`}
                        </T>
                        <T v="caption" c={tone.sub}>
                          {`${b.ride.title}${b.ride.sure ? '' : ', the usual time'}`}
                        </T>
                      </Hour>
                    </Middle>
                  </Sky>
                );
              const { it, i } = b;
              const photo = photoOf(it);
              const leg = legAfter(i);
              const warn = sunNote(it, i);
              return (
                <Sky key={b.id} from={tone.bg} to={to} stars={tone.night ? n : undefined}>
                  <Middle max={max}>
                    <Pressable
                      onPress={() => {
                        setItem(it);
                        track('timeline_item_opened', { kind: it.kind });
                      }}
                      accessibilityRole="button"
                      style={({ pressed }) => [{ paddingBottom: 14 }, pointer, pressed && { opacity: 0.85 }]}>
                      {photo ? <Scene place={photo} near={where} height={i === firstSight ? 350 : 280} dim={tone.dark} /> : null}
                      <Hour at={it.time} icon={photo ? undefined : itemIcon[it.kind]} tone={tone} style={{ paddingTop: 10 }}>
                        {justChanged(it.title) ? (
                          <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#FFCB57', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, marginBottom: 5 }}>
                            <Icon name="sparkles" size={12} color="#0F1B2E" />
                            <T v="label" c="#0F1B2E">
                              Just changed
                            </T>
                          </View>
                        ) : null}
                        {photo ? (
                          <T v="display" c={tone.ink} style={{ fontSize: 27, lineHeight: 29 }}>
                            {it.title}
                          </T>
                        ) : (
                          <T v="bodyStrong" c={tone.ink} style={{ fontSize: 18, lineHeight: 24 }}>
                            {stopTitle(it, trip.plan, trip.start_city)}
                          </T>
                        )}
                        <T c={tone.sub} style={{ fontSize: 15, lineHeight: 21, marginTop: 2 }}>
                          {[it.place && it.place !== it.title ? it.place : null, duration(it.duration), it.cost_per_person ? `about ${inr(it.cost_per_person)} each` : null].filter(Boolean).join(', ')}
                        </T>
                        {it.note ? (
                          <T c={tone.sub} style={{ fontSize: 15, lineHeight: 21, marginTop: 4 }}>
                            {it.note}
                          </T>
                        ) : null}
                        {warn ? (
                          <Row gap={6} style={{ marginTop: 6 }}>
                            <Icon name="sun" size={15} color={tone.ink} />
                            <T v="label" c={tone.ink} style={{ flex: 1, fontSize: 14, lineHeight: 18 }}>
                              {warn}
                            </T>
                          </Row>
                        ) : null}
                      </Hour>
                    </Pressable>
                    {leg ? (
                      <Hour icon={leg.walk ? 'walk' : 'car'} tone={tone} style={{ paddingTop: 2, paddingBottom: 16 }}>
                        <T v="caption" c={tone.sub} style={{ lineHeight: 19 }}>
                          {legText(leg)}
                        </T>
                      </Hour>
                    ) : null}
                  </Middle>
                </Sky>
              );
            })}

            <Foot tone={toneZ}>
              {(tone) => (
                <Middle max={max}>
                  {dayPoints.length || route ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 22 }}>
                      {dayPoints.length ? <Link icon="map" label="See it on the map" tone={tone} onPress={() => router.navigate(`/trip/${trip.id}/map?day=${sel + 1}&at=${Date.now()}` as never)} /> : null}
                      {route ? (
                        <Link
                          icon="route"
                          label="Directions"
                          tone={tone}
                          onPress={() => {
                            track('day_route_opened', { day: sel + 1 });
                            Linking.openURL(route);
                          }}
                        />
                      ) : null}
                    </View>
                  ) : null}
                  {next ? <NextDay d={next} n={sel + 2} place={next.items.map(photoOf).find(Boolean) ?? null} near={where} tone={tone} onPress={() => go(sel + 1, 'next')} /> : <View style={{ height: 30 }} />}
                </Middle>
              )}
            </Foot>
          </View>
        </View>
      </ScrollView>

      <Sheet visible={!!item} onClose={() => setItem(null)} title={item ? stopTitle(item, trip.plan, trip.start_city) : undefined}>
        {item ? (
          <Col gap={10}>
            {photoOf(item) ? <SightPhoto place={photoOf(item)!} near={where} height={180} round={10} /> : null}
            <T v="caption" c="textSecondary">
              {[item.time, item.place, duration(item.duration)].filter(Boolean).join(', ')}
            </T>
            {item.note ? <T v="body">{item.note}</T> : null}
            {item.cost_per_person ? (
              <T v="caption" c="textSecondary">
                {`Usually about ${inr(item.cost_per_person)} each`}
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
            {item.kind !== 'travel' && item.kind !== 'stay' ? (
              <Button
                label="Swap it for something else"
                icon="refresh"
                onPress={() => {
                  const q = `Swap ${item.title} on day ${sel + 1} for something else nearby`;
                  setItem(null);
                  track('stop_swap_asked', { kind: item.kind });
                  router.push(`/trip/${trip.id}/chat?ai=1&q=${encodeURIComponent(q)}&go=${Date.now()}` as never);
                }}
              />
            ) : null}
          </Col>
        ) : null}
      </Sheet>
    </View>
  );
}

/** Where the finger is. On the web the place is on the touch, not on the event. */
function finger(e: GestureResponderEvent): { x: number; y: number } {
  const n = e.nativeEvent;
  const t = n.changedTouches?.[0] ?? n.touches?.[0] ?? n;
  return { x: t.pageX, y: t.pageY };
}

/** The day keeps to a readable width; the sky behind it doesn't. */
function Middle({ max, children }: { max?: number; children: React.ReactNode }) {
  return <View style={{ width: '100%', maxWidth: max ?? 480, alignSelf: 'center' }}>{children}</View>;
}

function Foot({ tone, children }: { tone: Tone; children: (tone: Tone) => React.ReactNode }) {
  return <View style={{ flexGrow: 1, marginTop: -1, backgroundColor: tone.bg }}>{children(tone)}</View>;
}

function Link({ icon, label, tone, onPress }: { icon: 'map' | 'route'; label: string; tone: Tone; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 7, height: 40, paddingHorizontal: 13, borderRadius: 8, backgroundColor: tone.chip }, pointer, pressed && { opacity: 0.8 }]}>
      <Icon name={icon} size={17} color={tone.ink} />
      <T v="label" c={tone.ink} style={{ fontSize: 14.5, lineHeight: 18 }}>
        {label}
      </T>
    </Pressable>
  );
}

/** A day that ends with its sunset ends in the colour just after it. */
const DUSK = (t: Tone, dark: boolean): Tone => ({ ...t, bg: dark ? '#161232' : '#271F54', ink: '#FFFFFF', sub: '#CBD6EA', chip: 'rgba(255, 255, 255, 0.14)', line: 'rgba(255, 255, 255, 0.22)', dark: true });

/** Sights (and activities at a named place) get a photo. */
function photoOf(it: PlanItem): string | null {
  if (it.kind === 'sight') return sightPlace(it);
  if (it.kind === 'activity' && it.place) return sightPlace(it);
  return null;
}
