import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/Icon';
import { Photo, PlaceStill } from '@/components/photo';
import { type Lamp, NIGHT, ReachDial } from '@/components/ReachDial';
import { Slider } from '@/components/Slider';
import { SkyButton } from '@/components/TripHead';
import { Button, Card, Chip, Col, Row, Sheet, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { useChrome } from '@/lib/chrome';
import { addDays, inr, parseDay } from '@/lib/format';
import { remember } from '@/lib/foryou';
import { SPENDS } from '@/lib/go';
import { haptic } from '@/lib/haptics';
import { CITIES, themeForPlace } from '@/lib/ideas';
import { bestBreak, type Break, breakLabel, breakName, breaksFor, measure, type Trip, tripsFor } from '@/lib/leaves';
import { motionTag } from '@/lib/motion';
import { placeAt } from '@/lib/places';
import { PLACES, type Place, type Reach, reach, rideText, type Wont } from '@/lib/reach';
import { useTheme } from '@/theme';

const web = Platform.OS === 'web';
const pointer: ViewStyle = web ? ({ cursor: 'pointer' } as ViewStyle) : {};
const MARIGOLD = '#F6BC57';
const INK = '#0F1B2E';
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WAY: Record<Reach['ride']['way'], IconName> = { bus: 'bus', train: 'train', flight: 'plane', drive: 'car' };
const leaveText = (n: number) => (n === 0 ? 'No leave' : n === 1 ? '1 leave' : `${n} leaves`);

/** Pick your days off and your budget, and see everywhere they can take you from your city. */
export default function Leaves() {
  const params = useLocalSearchParams<{ leaves?: string; start?: string; end?: string }>();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const { profile, setHomeCity } = useAuth();
  const home = profile?.home_city || 'Bengaluru';
  const [other, setOther] = useState<string | null>(null);
  const city = other ?? (placeAt(home) ? home : 'Bengaluru');
  const from = useMemo(() => placeAt(city) ?? [12.97, 77.59], [city]) as [number, number];
  const given = useMemo(() => (params.start && params.end && parseDay(params.start) && parseDay(params.end) && params.start <= params.end ? measure(params.start, params.end) : null), [params.start, params.end]);
  const [leaves, setLeaves] = useState(() => given?.leaves ?? Math.min(6, Math.max(0, Math.round(Number(params.leaves ?? 1)) || (params.leaves === '0' ? 0 : 1))));
  const [spend, setSpend] = useState(SPENDS.indexOf(8000));
  const [people, setPeople] = useState<1 | 2 | 4>(4);
  const [when, setWhen] = useState<string | null>(given?.start ?? null);
  const [picked, setPicked] = useState<string | null>(null);
  const [cities, setCities] = useState(false);
  const strip = useRef<ComponentRef<typeof ScrollView>>(null);
  useChrome(NIGHT);

  const budget = SPENDS[spend];
  const breaks = useMemo(() => {
    const list = breaksFor(leaves);
    return given && given.leaves === leaves && !list.some((b) => b.start === given.start && b.end === given.end) ? [given, ...list] : list;
  }, [leaves, given]);
  const b = breaks.find((x) => x.start === when) ?? bestBreak(breaks);
  const month = b ? (parseDay(b.start) ?? new Date()).getMonth() + 1 : 1;
  const wont = useMemo<Wont[]>(() => (people === 1 ? ['share'] : []), [people]);
  const all = useMemo(() => (b ? tripsFor({ from, days: b.days, month, people, wont }, budget) : []), [from, b, month, people, wont, budget]);
  const by = useMemo(() => new Map(all.map((r) => [r.place.place, r])), [all]);
  const lit = useMemo(() => all.filter((r) => r.fits), [all]);
  // Good months first, then what gets you furthest for the money.
  const best = useMemo(() => [...lit].sort((x, y) => y.season - x.season || y.cost - x.cost), [lit]);
  const names = useMemo(() => best.map((r) => r.place.place), [best]);
  const lamp = useMemo(() => {
    const on = new Set(names);
    return (place: string): Lamp => (on.has(place) ? 'lit' : by.has(place) ? 'dear' : 'far');
  }, [names, by]);
  const chosen = picked ?? names[0] ?? [...all].sort((x, y) => x.cost - y.cost)[0]?.place.place ?? null;

  // The next stop on the slider that brings somewhere new.
  const more = useMemo(() => {
    for (let i = spend + 1; i < SPENDS.length; i++) {
      const extra = all.filter((r) => !r.fits && r.cost <= SPENDS[i]);
      if (extra.length) return { i, by: SPENDS[i] - budget, names: [...extra].sort((x, y) => y.season - x.season).map((r) => r.place.place) };
    }
    return null;
  }, [all, spend, budget]);

  const setDays = (n: number) => {
    haptic.select();
    setLeaves(n);
    setWhen(null);
    setPicked(null);
    track('leaves_changed', { leaves: n });
  };
  const pick = (place: string, by_: 'lamp' | 'photo') => {
    haptic.select();
    setPicked(place);
    track('leaves_place_picked', { place, by: by_ });
  };
  const plan = (p: Place, r: Trip | null) => {
    if (!b) return;
    const end = r ? addDays(b.start, r.uses - 1) : b.end;
    track('leaves_plan_tapped', { place: p.place, leaves, budget, days: b.days, cost: r?.cost ?? 0 });
    remember({ kind: 'view', text: p.place, theme: themeForPlace(p.place) });
    const name = breakName(b);
    router.push({ pathname: '/plan', params: { destination: p.place, start: b.start, end, people: String(people), budget: String(Math.max(budget, r?.cost ?? 0)), ...(name ? { label: `${name} break` } : {}) } });
  };

  const says = b ? `${lit.length} places within ${leaveText(leaves)} and ${inr(budget)} each from ${city}: ${names.slice(0, 12).join(', ')}${names.length > 12 ? ' and more' : ''}.` : '';
  const row: ViewStyle = { width: '100%', maxWidth: wide ? 1080 : 560, alignSelf: 'center', paddingHorizontal: 20 };

  const controls = (
    <Col gap={18}>
      <Col gap={2}>
        <Row between gap={12}>
          <T v="display" c="#FFFFFF" style={{ fontSize: 47, lineHeight: 49 }}>
            {leaveText(leaves)}
          </T>
          <Row gap={10}>
            <Turn icon="minus" label="Fewer leaves" off={leaves <= 0} onPress={() => setDays(leaves - 1)} />
            <Turn icon="plus" label="More leaves" off={leaves >= 6} onPress={() => setDays(leaves + 1)} />
          </Row>
        </Row>
        <T v="display" c={MARIGOLD} style={{ fontSize: 47, lineHeight: 49, fontVariant: ['tabular-nums'] }}>
          {`${inr(budget)} each`}
        </T>
        <Slider
          value={spend}
          steps={SPENDS.length}
          label="The most each of you can spend"
          text={inr(budget)}
          onChange={(i) => {
            setSpend(i);
            setPicked(null);
          }}
        />
      </Col>
      <View accessibilityRole="radiogroup" accessibilityLabel="How many of you" style={{ flexDirection: 'row', gap: 8 }}>
        {([1, 2, 4] as const).map((n) => (
          <Slot key={n} on={people === n} label={n === 1 ? 'Just me' : n === 2 ? 'Two of us' : 'Four of us'} onPress={() => setPeople(n)} />
        ))}
      </View>
    </Col>
  );

  const dates = (
    <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" accessibilityLabel="Which dates" style={{ flexGrow: 0, marginHorizontal: -20 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
      {breaks.map((x) => (
        <Slot
          key={x.start + x.end}
          // The dates it opens on may be further along the strip.
          onSet={x === b && !when ? (left) => strip.current?.scrollTo({ x: Math.max(0, left - 20), animated: false }) : undefined}
          on={x === b}
          label={breakLabel(x)}
          sub={`${x.days} days${breakName(x) ? `, ${breakName(x)}` : ''}`}
          onPress={() => {
            setWhen(x.start);
            setPicked(null);
            track('leaves_dates_picked', { days: x.days, holiday: breakName(x) || null });
          }}
        />
      ))}
    </ScrollView>
  );

  const picture = (
    <Col gap={8}>
      <Row between gap={10} center={false}>
        <View accessibilityLiveRegion="polite" style={{ flex: 1 }}>
          <T v="display" c="#FFFFFF" style={{ fontSize: 27, lineHeight: 30 }}>
            {lit.length ? `${lit.length} ${lit.length === 1 ? 'place' : 'places'} within reach` : 'Nothing within reach yet'}
          </T>
        </View>
        <T c="#B6C3E4" style={{ fontSize: 14, lineHeight: 30 }}>
          hours door to door
        </T>
      </Row>
      <View style={{ marginHorizontal: -14 }}>
        <ReachDial from={from} people={people} height={wide ? 520 : Math.min(430, Math.max(360, width * 1.02))} lamp={lamp} first={names} picked={chosen} onPick={(p) => pick(p, 'lamp')} says={says} />
      </View>
      {more ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            haptic.select();
            setSpend(more.i);
            setPicked(null);
            track('leaves_stretch_tapped', { by: more.by });
          }}
          style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 10, backgroundColor: 'rgba(255, 255, 255, 0.1)' }, pointer, pressed && { opacity: 0.8 }]}>
          <Icon name="plus" size={17} color={MARIGOLD} strokeWidth={2.4} />
          <T c="#FFFFFF" style={{ flex: 1, fontSize: 15.5, lineHeight: 21 }}>
            {`${inr(more.by)} more adds ${listed(more.names)}`}
          </T>
        </Pressable>
      ) : null}
    </Col>
  );

  const it = chosen ? PLACES.find((p) => p.place === chosen)! : null;
  const rest = best.filter((r) => r.place.place !== chosen);
  const detail = it && b ? <Chosen p={it} r={by.get(it.place) ?? null} b={b} month={month} budget={budget} from={from} people={people} wont={wont} onPlan={(r) => plan(it, r)} /> : null;

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 40 + insets.bottom }}>
        <View style={{ backgroundColor: NIGHT, paddingTop: insets.top + 9, paddingBottom: 20 }}>
          <View style={[row, { gap: 18 }]}>
            <Row between style={{ marginHorizontal: -6 }}>
              <SkyButton icon="arrow-left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
              <SkyButton icon="map-pin" label={`From ${city}. Change`} word={city} onPress={() => setCities(true)} />
            </Row>
            {wide ? (
              <View style={{ flexDirection: 'row', gap: 48, alignItems: 'flex-start' }}>
                <View style={{ width: 400, gap: 22 }}>
                  {controls}
                  {dates}
                </View>
                <View style={{ flex: 1 }}>{picture}</View>
              </View>
            ) : (
              <>
                {controls}
                {dates}
                {picture}
              </>
            )}
          </View>
        </View>

        <View style={[row, { paddingTop: 20, gap: 28 }]}>
          {wide && detail ? <View style={{ maxWidth: 520 }}>{detail}</View> : detail}
          {rest.length ? (
            <Col gap={12}>
              <T v="display" style={{ fontSize: 30, lineHeight: 32 }}>
                Also within reach
              </T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                {rest.map((r) => (
                  <Tile key={r.place.place} r={r} wide={wide} onPress={() => plan(r.place, r)} />
                ))}
              </View>
            </Col>
          ) : null}
          <T v="caption" c="textSecondary" style={{ lineHeight: 19 }}>
            {`Usual costs for the whole trip from ${city}: the way there and back, a simple room, food and getting around. Your plan works out the real ones. ${b?.moon ? 'This holiday goes by the moon and can move by a day. ' : ''}Check your office’s holiday list before you apply for leave.`}
          </T>
        </View>
      </ScrollView>

      <Sheet visible={cities} onClose={() => setCities(false)} title="Where do you start from?">
        <Row gap={8} wrap>
          {CITIES.map((x) => (
            <Chip
              key={x}
              label={x}
              selected={x === city}
              onPress={() => {
                setOther(x);
                setHomeCity(x).catch(() => {});
                setCities(false);
                setPicked(null);
                track('home_city_set', { city: x, from: 'leaves' });
              }}
            />
          ))}
        </Row>
      </Sheet>
    </View>
  );
}

/** "Hampi", "Hampi and Goa", "Hampi, Goa and 3 more". */
function listed(names: string[]) {
  if (names.length <= 2) return names.join(' and ');
  return names.length === 3 ? `${names[0]}, ${names[1]} and ${names[2]}` : `${names[0]}, ${names[1]} and ${names.length - 2} more`;
}

function Turn({ icon, label, onPress, off }: { icon: 'plus' | 'minus'; label: string; onPress: () => void; off: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={off} onPress={onPress} style={({ pressed }) => [{ width: 46, height: 46, borderRadius: 23, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', opacity: off ? 0.35 : pressed ? 0.8 : 1 }, pointer]}>
      <Icon name={icon} size={20} color={INK} strokeWidth={2.4} />
    </Pressable>
  );
}

/** One of a few answers on the night side of the page. */
function Slot({ label, sub, on, onPress, onSet }: { label: string; sub?: string; on: boolean; onPress: () => void; onSet?: (left: number) => void }) {
  return (
    <Pressable
      onLayout={onSet ? (e) => onSet(e.nativeEvent.layout.x) : undefined}
      accessibilityRole="radio"
      aria-checked={on}
      accessibilityLabel={sub ? `${label}, ${sub}` : label}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={({ pressed }) => [{ minHeight: 42, justifyContent: 'center', paddingHorizontal: 13, paddingVertical: sub ? 9 : 0, borderRadius: 9, backgroundColor: on ? MARIGOLD : 'rgba(255, 255, 255, 0.12)' }, pointer, pressed && { opacity: 0.8 }]}>
      <T v="bodyStrong" c={on ? INK : '#FFFFFF'} style={{ fontSize: 15.5, lineHeight: 20 }}>
        {label}
      </T>
      {sub ? (
        <T c={on ? '#3A3524' : '#C3CEE9'} style={{ fontSize: 14, lineHeight: 18 }}>
          {sub}
        </T>
      ) : null}
    </Pressable>
  );
}

const COLOURS = ['#1F5CC2', '#F0A63C', '#1B7550'];

/** The place that's picked: how you'd get there, how long you'd have, and where the money goes. */
function Chosen({ p, r, b, month, budget, from, people, wont, onPlan }: { p: Place; r: Trip | null; b: Break; month: number; budget: number; from: [number, number]; people: number; wont: Wont[]; onPlan: (r: Trip | null) => void }) {
  // Quicker, for more: the flight, when the usual way is a night on the road.
  const quick = useMemo(() => {
    if (!r || r.ride.way === 'flight' || r.ride.hours < 6) return null;
    const f = reach(p, { from, days: r.uses, month, people, wont: [...wont, 'long', 'night'] });
    return f && f.ride.way === 'flight' && f.cost > r.cost ? f : null;
  }, [p, r, from, month, people, wont]);
  // Not worth the journey in these days: how many it would take.
  const needs = useMemo(() => {
    if (r) return null;
    for (let d = b.days + 1; d <= 10; d++) if (reach(p, { from, days: d, month, people, wont })) return d;
    return null;
  }, [p, r, from, b, month, people, wont]);
  const season = Number(p.months[month - 1]);
  const over = r ? r.cost - budget : 0;
  const parts: [string, number][] = r
    ? [
        ['Travel', r.parts.travel],
        ['Stay', r.parts.stay],
        ['The rest', r.parts.spend],
      ]
    : [];
  const sum = parts.reduce((s, x) => s + x[1], 0) || 1;
  return (
    <Card pad={false} gap={0} style={{ overflow: 'hidden' }}>
      <View key={p.place} {...motionTag({ turn: 'next' })}>
        <View style={{ height: 216 }}>
          <PlaceStill place={p.place} theme={p.theme} style={StyleSheet.absoluteFill} />
          <LinearGradient pointerEvents="none" colors={['rgba(8,14,26,0)', 'rgba(8,14,26,0.1)', 'rgba(8,14,26,0.72)']} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
          <View style={{ position: 'absolute', left: 18, right: 18, bottom: 13 }}>
            <T v="display" c="#FFFFFF" style={{ fontSize: 38, lineHeight: 39 }}>
              {p.place}
            </T>
            <T c="#FFFFFF" style={{ fontSize: 16, lineHeight: 21 }}>
              {p.abroad && p.abroad !== p.place ? `${p.line}, in ${p.abroad}` : p.line}
            </T>
          </View>
        </View>
      </View>
      <Col gap={14} style={{ padding: 18 }}>
        {r ? (
          <>
            <Col gap={9}>
              <Fact icon={WAY[r.ride.way]} text={`${rideText(r.ride)}${r.ride.way === 'flight' ? '' : ' each way'}`} />
              <Fact icon="calendar" text={`About ${half(r.days)} there, ${r.nights} ${r.nights === 1 ? 'night' : 'nights'}${r.uses < b.days ? `. Uses ${r.uses} of your ${b.days} days` : ''}`} />
              <Fact icon="sun" text={season === 2 ? `${MONTH[month - 1]} is a good time to go` : `${MONTH[month - 1]} is fine, not its best`} />
            </Col>
            <Col gap={9}>
              <Row between center={false} gap={12}>
                <T v="amount" style={{ fontSize: 30, lineHeight: 34 }}>
                  {`About ${inr(r.cost)} each`}
                </T>
                {over > 0 ? (
                  <T v="bodyStrong" c="danger" style={{ fontSize: 15, lineHeight: 34 }}>
                    {`${inr(over)} over`}
                  </T>
                ) : null}
              </Row>
              <View style={{ flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', gap: 2 }}>
                {parts.map(([k, v], i) => (
                  <View key={k} style={{ flex: v / sum, backgroundColor: COLOURS[i] }} />
                ))}
              </View>
              <Row gap={14} wrap>
                {parts.map(([k, v], i) => (
                  <Row key={k} gap={6}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: COLOURS[i] }} />
                    <T v="caption" c="textSecondary">
                      {`${k} ${inr(Math.round(v / 100) * 100)}`}
                    </T>
                  </Row>
                ))}
              </Row>
              {quick ? (
                <T v="caption" c="textSecondary" style={{ lineHeight: 19 }}>
                  {`Flying takes about ${half(quick.ride.hours, 'h')} each way and costs about ${inr(quick.cost - r.cost)} more each.`}
                </T>
              ) : null}
            </Col>
          </>
        ) : (
          <T c="textSecondary" style={{ fontSize: 16, lineHeight: 22 }}>
            {season === 0 ? `${MONTH[month - 1]} isn’t a good time to go.` : needs ? `Too far for ${b.days} days. It’s worth it from ${needs} days.` : `Too far for ${b.days} days from your city.`}
          </T>
        )}
        <Button label={`Plan ${p.place.length > 14 ? 'this trip' : p.place}`} grow={false} onPress={() => onPlan(r)} />
      </Col>
    </Card>
  );
}

function Fact({ icon, text }: { icon: IconName; text: string }) {
  const { c } = useTheme();
  return (
    <Row gap={10}>
      <Icon name={icon} size={19} color={c.textSecondary} />
      <T style={{ flex: 1, fontSize: 16, lineHeight: 21 }}>{text}</T>
    </Row>
  );
}

const half = (n: number, unit: 'day' | 'h' = 'day') => {
  const x = Math.round(n * 2) / 2;
  const t = `${Math.floor(x) || (x ? '' : 0)}${x % 1 ? '½' : ''}`;
  return unit === 'h' ? `${t} h` : `${t} ${x === 1 ? 'day' : 'days'}`;
};

/** "Overnight train, 10 h", for a small card. */
const shortRide = (r: Reach['ride']) => rideText(r).replace(/^About /, '').replace(', about ', ', ').replace(' door to door', '');

function Tile({ r, wide, onPress }: { r: Trip; wide: boolean; onPress: () => void }) {
  const p = r.place;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Plan a trip to ${p.place}, ${r.uses} days. ${rideText(r.ride)}. About ${inr(r.cost)} each`}
      onPress={onPress}
      style={({ pressed }) => [{ flexBasis: wide ? 200 : '46%', flexGrow: 1, maxWidth: wide ? 260 : undefined, gap: 7, transform: [{ translateY: pressed ? 1 : 0 }] }, pointer]}>
      <Photo place={p.place} theme={p.theme} round={9} style={{ height: 132 }}>
        <View style={{ position: 'absolute', left: 8, bottom: 8, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: 'rgba(15, 27, 46, 0.82)' }}>
          <T v="label" c="#FFFFFF" style={{ fontSize: 13, lineHeight: 17 }}>{`${r.uses} days`}</T>
        </View>
      </Photo>
      <View>
        <Row between center={false} gap={8}>
          <T v="display" lines={1} style={{ fontSize: 21, lineHeight: 24, flex: 1 }}>
            {p.place}
          </T>
          <T v="bodyStrong" style={{ fontSize: 15.5, lineHeight: 24 }}>
            {inr(r.cost)}
          </T>
        </Row>
        <T v="caption" c="textSecondary" lines={1}>
          {shortRide(r.ride)}
        </T>
      </View>
    </Pressable>
  );
}
