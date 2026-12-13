import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Carousel, Glass, Photo, PlaceCard, PressScale, shadow } from '@/components/photo';
import { Button, Card, Chip, Col, Eyebrow, Row, Screen, SectionTitle, Sheet, T, useToast } from '@/components/ui';
import { myTrips } from '@/lib/api';
import { pickTicketImage } from '@/lib/image';
import { setPendingShot } from '@/lib/pending';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { daysIn, longWeekends } from '@/lib/dates';
import { compactRange, firstName, isoDay, nextWeekend, parseDay, range } from '@/lib/format';
import { CITIES, ideasFrom } from '@/lib/ideas';
import { prefetchPhotos } from '@/lib/photos';
import { supabase } from '@/lib/supabase';
import { nextIndex } from '@/lib/today';
import { useDictation } from '@/lib/voice';
import type { Trip } from '@/lib/types';
import { useTheme } from '@/theme';
import { type } from '@/theme/tokens';

const EXAMPLES = [
  { label: 'Hills with friends', text: '4 of us, hills and coffee estates, Christmas long weekend, veg food, bus is fine' },
  { label: 'Beach, low budget', text: '5 friends, a quiet beach, next weekend, under ₹8k each' },
  { label: 'Couple getaway', text: 'Me and my partner, relaxed trip, New Year long weekend, nice stay' },
  { label: 'Family by train', text: 'Family of 4 with kids, 4 days in January, by train, not too much walking' },
];

export default function Home() {
  const { c, dark } = useTheme();
  const { profile, setHomeCity, problem } = useAuth();
  const city = profile?.home_city || 'Bengaluru';
  const first = profile?.name ? firstName(profile.name) : '';
  const [text, setText] = useState('');
  const [focus, setFocus] = useState(false);
  const [pickCity, setPickCity] = useState(false);
  const [next, setNext] = useState<Trip | null>(null);
  const [toBook, setToBook] = useState(0);
  const toast = useToast();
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
        .then(async (ts) => {
          const n = ts.find((t) => !t.end_date || t.end_date >= today) ?? null;
          setNext(n);
          if (!n) return setToBook(0);
          const { count } = await supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('trip_id', n.id).eq('status', 'to_book');
          setToBook(count ?? 0);
        })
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

  const hour = new Date().getHours();
  const greet = hour < 5 ? 'Up late' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const input = useRef<{ focus: () => void } | null>(null);
  const addText = useCallback((t: string) => setText((prev) => (prev.trim() ? `${prev.trim()} ${t}` : t)), []);
  const voice = useDictation(addText);
  const today = isoDay(new Date());
  const daysAway = next?.start_date ? Math.round((parseDay(next.start_date)!.getTime() - parseDay(today)!.getTime()) / 86_400_000) : null;
  // During the trip the card opens Today and says what's next.
  const onTrip = daysAway !== null && daysAway <= 0 && !!next?.end_date && next.end_date >= today;
  const tripDays = next?.plan?.days ?? [];
  const nowItems = tripDays.find((d) => d.date === today)?.items ?? [];
  const nowNext = onTrip ? nowItems[nextIndex(nowItems, new Date().getHours() * 60 + new Date().getMinutes())] : undefined;
  const tripDayNo = tripDays.findIndex((d) => d.date === today);

  const pasteLink = async () => {
    track('home_link_tapped');
    try {
      // Some browsers ask first or never answer, so give up after a moment and use the box instead.
      const read = Platform.OS === 'web' && typeof navigator !== 'undefined' ? navigator.clipboard?.readText?.() : undefined;
      const clip = read ? await Promise.race([read, new Promise<string>((res) => setTimeout(() => res(''), 1500))]) : '';
      const url = clip?.match(/https?:\/\/\S+/)?.[0];
      if (url) {
        addText(url);
        toast('Added the link you copied. Add anything else, then tap the arrow.');
        return;
      }
    } catch {
      // The browser may not let pages read what was copied. Fall back to the box.
    }
    input.current?.focus();
    toast('Paste the link to a reel, blog or itinerary in the box.');
  };

  const fromShot = async () => {
    const pic = await pickTicketImage().catch(() => null);
    if (!pic) return;
    track('discover_plan_tapped', { typed: !!text.trim(), screenshot: true });
    setPendingShot(pic);
    plan({ shot: '1', ...(text.trim() ? { text: text.trim() } : {}) });
  };

  return (
    <Screen nav>
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 360,
          ...({
            backgroundImage: dark
              ? 'radial-gradient(90% 70% at 100% 0%, rgba(61, 111, 220, 0.22) 0%, rgba(61, 111, 220, 0) 70%), radial-gradient(70% 60% at 0% 10%, rgba(227, 176, 98, 0.10) 0%, rgba(227, 176, 98, 0) 70%)'
              : 'radial-gradient(90% 70% at 100% 0%, rgba(36, 87, 197, 0.10) 0%, rgba(36, 87, 197, 0) 70%), radial-gradient(70% 60% at 0% 10%, rgba(227, 168, 87, 0.14) 0%, rgba(227, 168, 87, 0) 70%)',
          } as object),
        }}
      />
      <Row between style={{ marginTop: 4 }}>
        <Col gap={2} style={{ flex: 1 }}>
          <Eyebrow>{first ? `${greet}, ${first}` : greet}</Eyebrow>
          <T v="hero">Where to next?</T>
        </Col>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Starting from ${city}. Change city`}
          onPress={() => setPickCity(true)}
          style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 11 }, Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null, pressed && { opacity: 0.8 }]}>
          <Icon name="map-pin" size={14} color={c.action} />
          <T v="label">{city}</T>
          <Icon name="chevron-down" size={13} color={c.mute} />
        </Pressable>
      </Row>

      <Card gap={12} style={[{ padding: 16, borderWidth: focus ? 1.5 : 1, borderColor: focus ? c.accentBorder : c.border }, shadow(dark ? 0.4 : 0.1)]}>
        <Row between>
          <Eyebrow c="sunText">Describe the trip</Eyebrow>
          {voice.listening ? (
            <T v="label" c="action">
              Listening…
            </T>
          ) : null}
        </Row>
        <TextInput
          ref={input as never}
          value={text}
          onChangeText={setText}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          multiline
          accessibilityLabel="Describe your trip"
          placeholder="4 of us, hills, Christmas long weekend, veg food, bus is fine"
          placeholderTextColor={c.mute}
          onKeyPress={(e) => {
            const ev = e.nativeEvent as { key: string; shiftKey?: boolean };
            if (Platform.OS === 'web' && ev.key === 'Enter' && !ev.shiftKey) {
              (e as unknown as { preventDefault?: () => void }).preventDefault?.();
              submit();
            }
          }}
          style={[type.title, { fontFamily: 'Fraunces_400Regular', fontSize: 20, lineHeight: 27, color: c.text, minHeight: 82, textAlignVertical: 'top' }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
        />
        <Row between>
          <Row gap={6} style={{ flex: 1 }} wrap>
            <Chip label="Link" icon="link" onPress={pasteLink} />
            <Chip label="Photo" icon="photo" onPress={fromShot} />
            {voice.available ? <Chip label={voice.listening ? 'Stop' : 'Voice'} icon="microphone" selected={voice.listening} onPress={() => (voice.listening ? voice.stop() : voice.start())} /> : null}
          </Row>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Plan it"
            disabled={!text.trim()}
            onPress={submit}
            style={({ pressed }) => [{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: text.trim() ? c.action : c.segTrack }, Platform.OS === 'web' && text.trim() ? ({ cursor: 'pointer' } as object) : null, pressed && { opacity: 0.85 }]}>
            <Icon name="arrow-up" size={22} color={text.trim() ? '#FFFFFF' : c.mute} strokeWidth={2.4} />
          </Pressable>
        </Row>
      </Card>

      {!text.trim() ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} style={{ marginHorizontal: -20, marginTop: -4 }}>
          <View style={{ width: 14 }} />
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
          <View style={{ width: 14 }} />
        </ScrollView>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          track('discover_plan_tapped', { typed: false });
          plan({});
        }}
        style={[{ alignSelf: 'flex-start', paddingVertical: 2 }, Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null]}>
        <T v="caption" c="link" style={{ fontFamily: 'Manrope_600SemiBold' }}>
          Or pick it step by step
        </T>
      </Pressable>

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
          <SectionTitle right={<Pressable accessibilityRole="link" onPress={() => router.push('/trips')}><T v="label" c="link">All trips</T></Pressable>}>{onTrip ? 'Your trip now' : 'Your next trip'}</SectionTitle>
          <PressScale label={`Open ${next.title}`} onPress={() => router.push(onTrip ? `/trip/${next.id}/travel` : `/trip/${next.id}`)} style={[{ borderRadius: 24, backgroundColor: c.card, overflow: 'hidden', borderWidth: 1, borderColor: c.border }, dark ? null : shadow(0.1)]}>
            <Photo place={next.destination ?? next.title} theme={next.theme} shade="bottom" style={{ height: 190 }}>
              <View style={{ position: 'absolute', top: 12, left: 12, flexDirection: 'row', gap: 6 }}>
                <Glass label={daysAway === null ? 'Dates to pick' : onTrip && tripDayNo >= 0 ? `Day ${tripDayNo + 1} of ${tripDays.length}` : daysAway <= 0 ? 'Happening now' : daysAway === 1 ? 'Tomorrow' : `In ${daysAway} days`} icon="calendar" />
              </View>
              <View style={{ position: 'absolute', left: 16, right: 16, bottom: 14, gap: 2 }}>
                <T v="display" c="#FFFFFF" lines={1}>
                  {next.title}
                </T>
                <T v="caption" c="rgba(255,255,255,0.9)" lines={1}>
                  {[compactRange(next.start_date, next.end_date), next.travellers ? `${next.travellers} ${next.travellers === 1 ? 'person' : 'people'}` : null].filter(Boolean).join(' · ')}
                </T>
              </View>
            </Photo>
            <Row between style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
              {onTrip ? (
                <T v="caption" c="text" style={{ flex: 1 }} lines={1}>
                  {nowNext ? `Next: ${nowNext.title}${nowNext.time ? ` · ${nowNext.time}` : ''}` : 'Your day, tickets and spends'}
                </T>
              ) : toBook ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.sunSoft, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 10 }}>
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.sun }} />
                  <T v="label" c="sunText">{`${toBook} ${toBook === 1 ? 'thing' : 'things'} to book`}</T>
                </View>
              ) : (
                <T v="caption" c="textSecondary">
                  Plan, bookings and chat in one place
                </T>
              )}
              <Row gap={4}>
                <T v="label" c="link">
                  {onTrip ? 'Open today' : 'Open trip'}
                </T>
                <Icon name="arrow-right" size={15} color={c.link} />
              </Row>
            </Row>
          </PressScale>
        </>
      ) : null}

      {weekends.length ? (
        <>
          <SectionTitle>Long weekends ahead</SectionTitle>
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
                  style={[{ width: 168, backgroundColor: c.card, borderRadius: 20, padding: 14, gap: 4, borderWidth: 1, borderColor: c.border }, dark ? null : shadow(0.06)]}>
                  <Row gap={6}>
                    <View style={{ backgroundColor: c.sunSoft, borderRadius: 999, paddingVertical: 3, paddingHorizontal: 8 }}>
                      <T v="label" c="sunText">
                        {leave}
                      </T>
                    </View>
                  </Row>
                  <T v="title" lines={1} style={{ fontSize: 19, marginTop: 4 }}>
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

      {hero ? (
        <>
          <SectionTitle>Idea of the day</SectionTitle>
          <PlaceCard
            place={hero.place}
            theme={hero.theme}
            title={hero.place}
            sub={hero.line}
            badge={`From ${city}`}
            badgeIcon="sparkles"
            height={240}
            onPress={() => {
              track('idea_tapped', { place: hero.place, city, hero: true });
              plan({ destination: hero.place, length: hero.length });
            }}
          />
        </>
      ) : null}

      {short.length ? (
        <>
          <SectionTitle right={<T v="label" c="mute">{`Next: ${range(wkStart, wkEnd)}`}</T>}>Weekend getaways</SectionTitle>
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
