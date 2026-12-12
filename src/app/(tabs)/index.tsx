import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Carousel, Glass, Hero, PlaceCard, PressScale, shadow } from '@/components/photo';
import { Button, Card, Chip, Row, Screen, SectionTitle, Sheet, T } from '@/components/ui';
import { myTrips } from '@/lib/api';
import { pickTicketImage } from '@/lib/image';
import { setPendingShot } from '@/lib/pending';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { daysIn, longWeekends } from '@/lib/dates';
import { compactRange, firstName, isoDay, nextWeekend, range } from '@/lib/format';
import { CITIES, ideasFrom } from '@/lib/ideas';
import { prefetchPhotos } from '@/lib/photos';
import type { Trip } from '@/lib/types';
import { useTheme } from '@/theme';
import { type } from '@/theme/tokens';

const EXAMPLES = [
  { label: 'Hills with friends', text: '4 of us, hills and coffee estates, Christmas long weekend, veg food, bus is fine' },
  { label: 'Beach, low budget', text: '5 friends, a quiet beach, next weekend, under ₹8k each' },
  { label: 'Couple getaway', text: 'Me and my partner, relaxed trip, New Year long weekend, nice stay' },
  { label: 'Family by train', text: 'Family of 4 with kids, 4 days in January, by train, not too much walking' },
];

export default function Discover() {
  const { c, dark } = useTheme();
  const { profile, setHomeCity, problem } = useAuth();
  const city = profile?.home_city || 'Bengaluru';
  const first = profile?.name ? firstName(profile.name) : '';
  const [text, setText] = useState('');
  const [focus, setFocus] = useState(false);
  const [pickCity, setPickCity] = useState(false);
  const [next, setNext] = useState<Trip | null>(null);
  const [wkStart, wkEnd] = nextWeekend();
  const weekends = useMemo(() => longWeekends(isoDay(new Date()), 4), []);

  const all = ideasFrom(city);
  const short = all.filter((i) => i.length === 'weekend');
  const longer = all.filter((i) => i.length !== 'weekend');
  // A different hero photo each day.
  const [dayNo] = useState(() => Math.floor(Date.now() / 86_400_000));
  const hero = short.length ? short[dayNo % short.length] : all[0];

  useEffect(() => {
    prefetchPhotos(all.map((i) => i.place));
  }, [all]);

  useFocusEffect(
    useCallback(() => {
      const today = isoDay(new Date());
      myTrips()
        .then((ts) => setNext(ts.find((t) => !t.end_date || t.end_date >= today) ?? null))
        .catch(() => {});
    }, []),
  );

  const plan = (params: Record<string, string>) => router.push({ pathname: '/plan', params });
  const submit = () => {
    const t = text.trim();
    if (!t) return;
    track('discover_plan_tapped', { typed: true, chars: t.length });
    plan({ text: t });
  };

  return (
    <Screen>
      <Hero
        place={hero?.place}
        theme={hero?.theme}
        height={340}
        top={
          <>
            <Glass label="Trip Companion" icon="compass" />
            <Glass label={city} icon="map-pin" onPress={() => setPickCity(true)} />
          </>
        }>
        {hero ? (
          <T v="label" c="rgba(255,255,255,0.85)">
            {`${hero.place} · ${hero.line.split(' · ')[0]}`}
          </T>
        ) : null}
        <T v="display" c="#FFFFFF" style={{ fontSize: 34, lineHeight: 40, letterSpacing: -0.5 }}>
          {first ? `Where next, ${first}?` : 'Where next?'}
        </T>
        <T v="body" c="rgba(255,255,255,0.9)" style={{ marginBottom: 34 }}>
          Type the trip in your words, or paste a link to a reel or blog. I&apos;ll plan it for the whole group.
        </T>
      </Hero>

      <View style={{ marginTop: -50 }}>
        <Card gap={12} style={[{ padding: 14, borderWidth: focus ? 1.5 : 0, borderColor: c.accentBorder }, shadow(dark ? 0.4 : 0.14)]}>
          <Row gap={8} center={false}>
            <View style={{ paddingTop: 2 }}>
              <Icon name="sparkles" size={18} color={c.aiIcon} />
            </View>
            <TextInput
              value={text}
              onChangeText={setText}
              onFocus={() => setFocus(true)}
              onBlur={() => setFocus(false)}
              multiline
              accessibilityLabel="Describe your trip"
              placeholder="3 of us, Coorg, Christmas long weekend, veg food, bus is fine"
              placeholderTextColor={c.textSecondary}
              onKeyPress={(e) => {
                const ev = e.nativeEvent as { key: string; shiftKey?: boolean };
                if (Platform.OS === 'web' && ev.key === 'Enter' && !ev.shiftKey) {
                  (e as unknown as { preventDefault?: () => void }).preventDefault?.();
                  submit();
                }
              }}
              style={[type.body, { flex: 1, fontSize: 15.5, lineHeight: 22, color: c.text, minHeight: 66, textAlignVertical: 'top' }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
            />
          </Row>
          {!text.trim() ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} style={{ marginHorizontal: -14 }}>
              <View style={{ width: 8 }} />
              {EXAMPLES.map((e) => (
                <Chip
                  key={e.label}
                  label={e.label}
                  tag
                  onPress={() => {
                    setText(e.text);
                    track('example_tapped', { example: e.label });
                  }}
                />
              ))}
              <View style={{ width: 8 }} />
            </ScrollView>
          ) : null}
          <Row gap={8}>
            <Button label="Plan it" icon="sparkles" disabled={!text.trim()} onPress={submit} />
            <Button
              label="Pick options"
              kind="secondary"
              grow={false}
              onPress={() => {
                track('discover_plan_tapped', { typed: false });
                plan({});
              }}
            />
          </Row>
          <Pressable
            accessibilityRole="button"
            onPress={async () => {
              const pic = await pickTicketImage().catch(() => null);
              if (!pic) return;
              track('discover_plan_tapped', { typed: !!text.trim(), screenshot: true });
              setPendingShot(pic);
              plan({ shot: '1', ...(text.trim() ? { text: text.trim() } : {}) });
            }}
            style={[{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 2 }, Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null]}>
            <Icon name="photo" size={15} color={c.link} />
            <T v="caption" c="link">
              Plan from a screenshot of a reel or post
            </T>
          </Pressable>
        </Card>
      </View>

      {problem ? (
        <Card gap={8}>
          <T v="bodyStrong">{"Can't connect right now"}</T>
          <T v="caption" c="textSecondary">
            {problem}
          </T>
          <Button
            label="Try again"
            kind="secondary"
            grow={false}
            onPress={() => {
              if (typeof window !== 'undefined') window.location.reload();
            }}
          />
        </Card>
      ) : null}

      {next ? (
        <>
          <SectionTitle>Your next trip</SectionTitle>
          <PlaceCard
            place={next.destination ?? next.title}
            theme={next.theme}
            title={next.title}
            sub={[compactRange(next.start_date, next.end_date), next.travellers ? `${next.travellers} people` : null].filter(Boolean).join(' · ')}
            badge="Open trip"
            badgeIcon="arrow-right"
            height={170}
            onPress={() => router.push(`/trip/${next.id}`)}
          />
        </>
      ) : null}

      {weekends.length ? (
        <>
          <SectionTitle>Long weekends coming up</SectionTitle>
          <Carousel itemWidth={168} gap={10}>
            {weekends.map((w) => {
              const days = daysIn(w.start, w.end);
              const leave = days === 4 ? 'Take 1 day off' : `${days} days`;
              return (
                <PressScale
                  key={w.start}
                  label={`${w.label} long weekend`}
                  onPress={() => {
                    track('long_weekend_tapped', { label: w.label });
                    plan({ start: w.start, end: w.end, label: `${w.label} long weekend`, ...(text.trim() ? { text: text.trim() } : {}) });
                  }}
                  style={[{ width: 168, backgroundColor: c.card, borderRadius: 16, padding: 12, gap: 4 }, dark ? { borderWidth: 1, borderColor: c.border } : shadow(0.08)]}>
                  <Row gap={6}>
                    <Icon name="calendar" size={15} color={c.action} />
                    <T v="label" c="action">
                      {leave}
                    </T>
                  </Row>
                  <T v="bodyStrong" lines={1}>
                    {w.label}
                  </T>
                  <T v="caption" c="textSecondary" lines={1}>
                    {range(w.start, w.end)}
                  </T>
                </PressScale>
              );
            })}
          </Carousel>
        </>
      ) : null}

      {short.length ? (
        <>
          <SectionTitle right={<T v="caption" c="textSecondary">{range(wkStart, wkEnd)}</T>}>{`Weekend getaways from ${city}`}</SectionTitle>
          <Carousel itemWidth={236}>
            {short.map((i) => (
              <PlaceCard
                key={i.place}
                place={i.place}
                theme={i.theme}
                title={i.place}
                sub={i.line}
                badge="Weekend"
                badgeIcon="calendar"
                width={236}
                height={300}
                onPress={() => {
                  track('idea_tapped', { place: i.place, city });
                  plan({ destination: i.place, length: i.length });
                }}
              />
            ))}
          </Carousel>
        </>
      ) : null}

      {longer.length ? (
        <>
          <SectionTitle>Longer trips</SectionTitle>
          <Carousel itemWidth={292}>
            {longer.map((i) => (
              <PlaceCard
                key={i.place}
                place={i.place}
                theme={i.theme}
                title={i.place}
                sub={i.line}
                badge={i.length === 'week' ? 'A week' : '4–6 days'}
                badgeIcon="luggage"
                width={292}
                height={196}
                onPress={() => {
                  track('idea_tapped', { place: i.place, city });
                  plan({ destination: i.place, length: i.length });
                }}
              />
            ))}
          </Carousel>
        </>
      ) : null}

      {!all.length ? (
        <T v="caption" c="textSecondary">
          {`Type a place above and I'll plan it from ${city}.`}
        </T>
      ) : null}

      <Pressable onPress={() => router.push('/about')} style={{ alignSelf: 'center', paddingVertical: 8 }}>
        <T v="label" c="textSecondary" center>
          Place photos from Wikipedia · Prices are estimates until you book
        </T>
      </Pressable>

      <Sheet visible={pickCity} onClose={() => setPickCity(false)} title="Where do you start from?">
        <Row gap={6} wrap>
          {CITIES.map((cty) => (
            <Chip
              key={cty}
              label={cty}
              selected={cty === city}
              onPress={() => {
                setHomeCity(cty);
                setPickCity(false);
                track('home_city_set', { city: cty });
              }}
            />
          ))}
        </Row>
        <T v="caption" c="textSecondary">
          Not listed? Type your city when you plan a trip.
        </T>
      </Sheet>
    </Screen>
  );
}
