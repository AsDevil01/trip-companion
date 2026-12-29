import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, useWindowDimensions, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { HomeStage, type Page } from '@/components/home/HomeStage';
import { HowFar } from '@/components/home/HowFar';
import { Road } from '@/components/home/Road';
import { SayIt } from '@/components/home/SayIt';
import { Together } from '@/components/home/Together';
import { Weekends } from '@/components/home/Weekends';
import { Still } from '@/components/Still';
import { Seam } from '@/components/TripHead';
import { Button, Card, Chip, Row, Sheet, T, UnderClock, useToast } from '@/components/ui';
import { track } from '@/lib/analytics';
import { myTrips } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { compactRange, isoDay } from '@/lib/format';
import { breakName, holidayBreaks } from '@/lib/leaves';
import { forYou, type Interest, interests, remember, roadFrom, way } from '@/lib/foryou';
import { whenIdle } from '@/lib/gpu';
import { CITIES, themeForPlace } from '@/lib/ideas';
import { pickTicketImage } from '@/lib/image';
import { leavingLine, partOfDay, phaseOf } from '@/lib/journey';
import { scrollToTop } from '@/lib/motion';
import { sceneFor } from '@/lib/world/match';
import { skyAt } from '@/lib/world/sky';
import { whereIs } from '@/lib/world/where';
import { onReturn } from '@/lib/offline';
import { setPendingShot } from '@/lib/pending';
import { isOld } from '@/lib/picks';
import { placeAt } from '@/lib/places';
import { supabase } from '@/lib/supabase';
import { nextIndex } from '@/lib/today';
import type { Booking, Trip } from '@/lib/types';
import { useDictation } from '@/lib/voice';
import { useTheme } from '@/theme';
import type { TripThemeName } from '@/theme/tokens';

const web = Platform.OS === 'web';
const pointer: ViewStyle = web ? ({ cursor: 'pointer' } as ViewStyle) : {};
const BENGALURU: [number, number] = [12.97, 77.59];
/** Counts days, so each one gets its own places. */
const dayNumber = () => Math.floor(Date.now() / 86_400_000);

/** What kind of trip some typed words are about, for picking ideas later. */
function themeOf(text: string): TripThemeName {
  const m = sceneFor(text).id;
  const kind = m.startsWith('any:') ? m.slice(4) : '';
  const map: Record<string, TripThemeName> = { hills: 'hills', beach: 'beach', snow: 'snow', desert: 'desert', backwaters: 'backwaters', city: 'city', heritage: 'heritage', gopuram: 'heritage', shikhara: 'heritage', fort: 'heritage' };
  return map[kind] ?? themeForPlace(text);
}

export default function Home() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= 760;
  const gutter = 20;
  const { profile, setHomeCity, problem } = useAuth();
  const city = profile?.home_city || 'Bengaluru';
  const toast = useToast();
  const [text, setText] = useState('');
  const [pickCity, setPickCity] = useState(false);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [next, setNext] = useState<Trip | null>(null);
  const [things, setThings] = useState<Booking[]>([]);
  const [seen, setSeen] = useState<Interest[]>([]);
  const weekends = useMemo(() => holidayBreaks(isoDay(new Date()), 6), []);
  const [dayNo, setDayNo] = useState(dayNumber);
  const input = useRef<{ focus: () => void } | null>(null);
  const end = useRef<unknown>(null);

  useFocusEffect(
    useCallback(() => {
      const load = () => {
        interests().then(setSeen);
        myTrips()
          .then(async (ts) => {
            setTrips(ts);
            const n = ts.find((t) => phaseOf(t).k !== 'over') ?? null;
            setNext(n);
            if (!n) return;
            const { data } = await supabase.from('bookings').select('id, kind, title, status, details').eq('trip_id', n.id);
            setThings(((data ?? []) as Booking[]).filter((b) => !isOld(b)));
          })
          .catch(() => {});
      };
      load();
      // Left open and come back to, maybe on another day: the road goes somewhere new.
      return onReturn(() => {
        load();
        setDayNo(dayNumber());
      });
    }, []),
  );

  const plan = useCallback((params: Record<string, string>) => {
    if (params.destination) remember({ kind: 'view', text: params.destination, theme: themeForPlace(params.destination) });
    router.push({ pathname: '/plan', params });
  }, []);
  const submit = () => {
    const t = text.trim();
    if (!t) return;
    track('discover_plan_tapped', { typed: true, chars: t.length });
    remember({ kind: 'search', text: t, theme: themeOf(t) });
    plan({ text: t });
  };

  // ---------- the pages of the picture ----------
  const picks = useMemo(() => forYou(city, trips, seen, dayNo), [city, trips, seen, dayNo]);
  const pages = useMemo<Page[]>(() => {
    const out: Page[] = [];
    if (next) {
      const now = new Date();
      // Friends are being asked, and there is no place yet.
      const nowhere = !next.destination;
      const w = whereIs(next.destination ?? 'Somewhere good', next.theme, nowhere ? null : next.title);
      const phase = phaseOf(next, things, now);
      const onTrip = phase.k !== 'ahead' && phase.k !== 'none';
      const days = next.plan?.days ?? [];
      const dayNow = days.findIndex((d) => d.date === isoDay(now));
      const items = days[dayNow]?.items ?? [];
      const upNext = phase.k === 'there' ? items[nextIndex(items, now.getHours() * 60 + now.getMinutes())] : undefined;
      const total = things.length;
      const open = things.filter((b) => b.status === 'to_book').length;
      const left = total ? (open ? `${open} of ${total} things left to book.` : 'Everything is booked.') : 'Plan, bookings and chat in one place.';
      const says = leavingLine(phase);
      const line =
        phase.k === 'there'
          ? `${dayNow >= 0 ? `Day ${dayNow + 1} of ${days.length}. ` : 'You’re on your trip. '}${upNext ? `Next: ${upNext.title}${upNext.time ? `, ${upNext.time}` : ''}.` : 'Your day, tickets and spends are inside.'}`
          : phase.k === 'leaving'
            ? `${says}. Your ticket and packing list are inside.`
            : phase.k === 'going'
              ? `${says}. Your ticket and day 1 are inside.`
              : phase.k === 'home'
                ? `${says}. Add the last spends and settle up.`
                : phase.k === 'ahead'
                  ? `${phase.days === 1 ? says : `${compactRange(next.start_date, next.end_date)}, you leave in ${phase.days} days`}. ${left}`
                  : nowhere
                    ? 'No place yet. See who’s in and which dates suit everyone.'
                    : `No dates yet. ${left}`;
      out.push({
        key: 'trip',
        tag: phase.k === 'leaving' ? `Leaving ${partOfDay(phase.ride.at)}` : onTrip ? 'Your trip now' : 'Your trip',
        icon: 'luggage',
        name: w.say,
        local: w.local,
        id: w.id,
        own: w.own,
        at: w.at,
        line,
        action: { label: onTrip ? 'Open today' : 'Open trip', long: `Open ${next.title}`, go: () => router.push(onTrip ? `/trip/${next.id}/travel` : `/trip/${next.id}`) },
        lit: total ? 0.35 + (0.65 * (total - open)) / total : 1,
      });
    }
    const h = whereIs(city, 'city');
    out.push({ key: 'home', tag: city, icon: 'home', name: 'Where to next?', id: h.id, own: h.own, at: h.at, line: 'Say who’s going, when and what you like. You’ll have a full plan in about a minute.' });
    for (const { spot, why } of picks.picks) {
      const w = whereIs(spot.place, spot.theme);
      const go = way(city, spot);
      out.push({
        key: spot.place,
        tag: spot.place,
        name: spot.place,
        local: w.local,
        id: w.id,
        own: w.own,
        at: spot.at,
        line: `${why ? `${why}. ` : ''}${spot.line}. ${go.text}.`,
        action: {
          label: spot.place.length > 11 ? 'Plan this' : `Plan ${spot.place}`,
          long: `Plan a trip to ${spot.place}`,
          go: () => {
            track('foryou_tapped', { place: spot.place, reason: why ?? go.text, personal: picks.personal, abroad: !!spot.abroad });
            plan({ destination: spot.place, length: spot.length });
          },
        },
      });
    }
    return out;
  }, [next, things, city, picks, plan]);

  // Which page is up, remembered by name so it holds still when trips arrive.
  const [at, setAt] = useState<string | null>(null);
  const index = Math.max(0, at ? pages.findIndex((p) => p.key === at) : 0);
  const show = (i: number, by: 'swipe' | 'tag' | 'arrow' | 'auto') => {
    const p = pages[i];
    if (!p) return;
    setAt(p.key);
    if (by !== 'auto') track('page_turned', { to: p.key === 'trip' ? 'trip' : p.tag, by });
  };

  // What's further down the page waits until the first view is drawn.
  const [below, setBelow] = useState(!web);
  useEffect(() => whenIdle(() => setBelow(true), 300), []);
  const homeAt = useMemo(() => placeAt(city), [city]);
  const stops = useMemo(() => roadFrom(city, picks.picks.map((p) => p.spot.place), dayNo), [city, picks, dayNo]);

  // ---------- ways to say what you want ----------
  const addText = useCallback((t: string) => setText((prev) => (prev.trim() ? `${prev.trim()} ${t}` : t)), []);
  const voice = useDictation(addText);
  const pasteLink = async () => {
    track('home_link_tapped');
    try {
      // Some browsers ask first or never answer, so give up after a moment and use the box instead.
      const read = web && typeof navigator !== 'undefined' ? navigator.clipboard?.readText?.() : undefined;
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

  const toTop = (from: unknown) => {
    track('home_end_top', {});
    setAt('home');
    if (!scrollToTop(from ?? end.current)) input.current?.focus();
  };

  const here = whereIs(city, 'city');
  const [lat, lon] = here.at;
  const [ground, setGround] = useState(() => skyAt([lat, lon]).ground);
  useEffect(() => {
    const set = () => setGround(skyAt([lat, lon]).ground);
    set();
    const t = setInterval(set, 120_000);
    return () => clearInterval(t);
  }, [lat, lon]);

  return (
    <View style={{ flex: 1, backgroundColor: ground }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ backgroundColor: c.page }} keyboardShouldPersistTaps="handled">
        <UnderClock />
        <HomeStage
          pages={pages}
          index={index}
          onIndex={show}
          label={picks.title}
          city={city}
          onCity={() => setPickCity(true)}
          text={text}
          onText={setText}
          inputRef={input}
          onSubmit={submit}
          onLink={pasteLink}
          onPhoto={fromShot}
          voice={voice}
          onExample={(label) => track('example_tapped', { example: label })}
          onSteps={() => {
            track('discover_plan_tapped', { typed: false });
            plan({});
          }}
          quiet={!!next}
        />
        <Edge fill={c.page} />

        <View style={{ width: '100%', maxWidth: wide ? 960 : undefined, alignSelf: 'center', paddingHorizontal: gutter, gap: 40, paddingTop: 18 }}>
          {problem ? (
            <Card gap={8}>
              <T v="bodyStrong">{'Can’t connect right now'}</T>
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

          <Together
            name={profile?.name?.trim() ?? ''}
            wide={wide}
            onAsk={() => {
              track('ask_friends_tapped', { from: 'home' });
              router.push('/ask' as never);
            }}
          />

          <SayIt wide={wide} />

          {weekends.length ? (
            <View style={{ gap: 12 }}>
              <T v="display" style={{ fontSize: 30, lineHeight: 31 }}>
                Long weekends ahead
              </T>
              <Weekends
                list={weekends}
                gutter={gutter}
                onPick={(w) => {
                  track('long_weekend_tapped', { label: breakName(w) });
                  // Words already in the box say where, so the plan starts from them; otherwise see where those days can go.
                  if (text.trim()) plan({ start: w.start, end: w.end, label: `${breakName(w)} break`, text: text.trim() });
                  else router.push({ pathname: '/leaves', params: { start: w.start, end: w.end } } as never);
                }}
              />
            </View>
          ) : null}

          {below ? (
            <HowFar
              city={homeAt ? city : 'Bengaluru'}
              from={homeAt ?? BENGALURU}
              gutter={gutter}
              wide={wide}
              onOpen={() => {
                track('leaves_opened', { from: 'home' });
                router.push('/leaves' as never);
              }}
            />
          ) : null}

          {!below ? <View style={{ height: 1400 }} /> : null}
          {below && stops.length ? (
            <View style={{ gap: 14 }}>
              <T v="display" style={{ fontSize: 40, lineHeight: 38, maxWidth: 330 }}>
                Scroll further, go further
              </T>
              <Road
                city={city}
                stops={stops}
                wide={wide}
                gutter={gutter}
                onTop={toTop}
                onPlan={() => {
                  track('home_end_plan', {});
                  scrollToTop(end.current);
                  setTimeout(() => input.current?.focus(), 450);
                }}
                onPick={(s) => {
                  track('idea_tapped', { place: s.place, city, km: s.km, road: true });
                  plan({ destination: s.place, length: s.length });
                }}
              />
            </View>
          ) : null}
        </View>

        {/* Home again: the page stands on its own ground, so there is nothing below it to look for. */}
        <Still id={here.id} at={here.at} style={{ height: wide ? 320 : 236 }} />
        <Seam colour={ground} />
        <View style={{ backgroundColor: ground, paddingHorizontal: gutter, paddingTop: 2, paddingBottom: 92 + insets.bottom, alignItems: 'center' }}>
          <View ref={end as never} />
          <T v="caption" c="#B6C3DC" center>
            Photos from Wikipedia. Costs get exact as you book.
          </T>
          <Pressable accessibilityRole="link" onPress={() => router.push('/about')} style={[{ paddingVertical: 10, paddingHorizontal: 12 }, pointer]}>
            <T v="caption" c="#E6ECF7" style={{ fontFamily: 'Anek_600' }}>
              About this app
            </T>
          </Pressable>
        </View>
      </ScrollView>

      <Sheet visible={pickCity} onClose={() => setPickCity(false)} title="Where do you start from?">
        <Row gap={8} wrap>
          {CITIES.map((cty) => (
            <Chip
              key={cty}
              label={cty}
              selected={cty === city}
              onPress={() => {
                setHomeCity(cty).catch((e: Error) => toast(e.message));
                setPickCity(false);
                setAt('home');
                track('home_city_set', { city: cty });
              }}
            />
          ))}
        </Row>
        <T v="caption" c="textSecondary">
          Not listed? Type your city when you plan a trip.
        </T>
      </Sheet>
    </View>
  );
}

/** The top edge of the page, cut by hand, laid over the ground above it. */
function Edge({ fill }: { fill: string }) {
  return (
    <View pointerEvents="none" style={[{ height: 18, marginTop: -17 }, web ? ({ filter: 'drop-shadow(0 -2px 2px rgba(3, 8, 22, 0.45))', clipPath: 'inset(-12px 0 0 0)' } as object) : null]}>
      <Svg width="100%" height={18} viewBox="0 0 400 18" preserveAspectRatio="none">
        <Path d="M0 9C28 4 52 3 84 6s50 7 82 5 44-9 78-8 48 8 80 8 46-6 76-5v14H0z" fill={fill} />
      </Svg>
    </View>
  );
}
