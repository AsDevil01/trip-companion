// The top of Home: one picture of a place, and the box where you say what trip you want.
// Swipe to turn the page to the next place. Type one, and the world turns to it.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, type ScrollViewInstance, TextInput, useWindowDimensions, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/Icon';
import { Seam } from '@/components/TripHead';
import { T } from '@/components/ui';
import { World } from '@/components/World';
import { useChrome } from '@/lib/chrome';
import { exampleDates } from '@/lib/dates';
import { gpuTier } from '@/lib/gpu';
import { useGrow } from '@/lib/grow';
import { useReduceMotion } from '@/lib/motion';
import { havePic } from '@/lib/world/load';
import { sceneFor } from '@/lib/world/match';
import { clockAt } from '@/lib/world/names';
import { modeIn, peopleIn } from '@/lib/world/read';
import { skyAt } from '@/lib/world/sky';
import { useAir, wantWeather } from '@/lib/world/weather';
import { whereIs } from '@/lib/world/where';
import { useSteadyWindow } from '@/lib/window';
import { useTheme } from '@/theme';
import { radius } from '@/theme/tokens';

const web = Platform.OS === 'web';
const pointer: ViewStyle = web ? ({ cursor: 'pointer' } as ViewStyle) : {};
/** The tab bar, and everything between the picture and it. */
const NAV = 64;
const PANEL = 262;
/** Between the picture and the box: the line of words, and the gaps round it. */
const WORDS = 75;

export type Page = {
  key: string;
  /** Its name in the row of places. */
  tag: string;
  icon?: IconName;
  /** Lettering in the sky. */
  name: string;
  local?: string;
  /** Which picture, whether it's of this very place, and where that is. */
  id: string;
  own: boolean;
  at: [number, number];
  /** One or two plain sentences under the picture. */
  line: string;
  action?: { label: string; long: string; go: () => void };
  lit?: number;
};

/** Trips to start from. The dates move on by themselves, so nobody is offered a holiday that has passed. */
const examples = (d: ReturnType<typeof exampleDates>) => [
  { label: 'Hills with friends', text: `4 of us, hills and coffee estates, ${d.next} long weekend, veg food, bus is fine` },
  { label: 'Beach, low budget', text: '5 friends, a quiet beach, next weekend, under ₹8k each' },
  { label: 'Couple getaway', text: `Me and my partner, relaxed trip, ${d.later} long weekend, nice stay` },
  { label: 'Family by train', text: `Family of 4 with kids, 4 days in ${d.month}, by train, not too much walking` },
];

function useLater<V>(value: V, ms: number): V {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

const cap = (s: string) => s.replace(/(^|\s)\S/g, (m) => m.toUpperCase());

export function HomeStage({
  pages,
  index,
  onIndex,
  label,
  city,
  onCity,
  text,
  onText,
  inputRef,
  onSubmit,
  onLink,
  onPhoto,
  voice,
  onExample,
  onSteps,
  quiet,
}: {
  pages: Page[];
  index: number;
  onIndex: (i: number, by: 'swipe' | 'tag' | 'arrow' | 'auto') => void;
  /** What the row of places is: "Picked for you" or "Ideas". */
  label: string;
  city: string;
  onCity: () => void;
  text: string;
  onText: (t: string) => void;
  inputRef: React.RefObject<{ focus: () => void } | null>;
  onSubmit: () => void;
  onLink: () => void;
  onPhoto: () => void;
  voice: { available: boolean; listening: boolean; start: () => void; stop: () => void };
  onExample: (label: string) => void;
  onSteps: () => void;
  /** Don't turn pages by itself (you have a trip coming up, so that's what you came for). */
  quiet: boolean;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useSteadyWindow();
  const wide = width >= 760;
  const calm = useReduceMotion();
  const dates = useMemo(() => exampleDates(), []);
  const [focus, setFocus] = useState(false);
  const page = pages[Math.min(index, pages.length - 1)];
  // Typing on a phone, the keyboard covers the lower half: the picture makes room for the whole box, send button and all.
  // It gives the room back a moment after the box is left. The tap that leaves it is often the one on the send button,
  // and that must not slide away from under the finger.
  const [near, setNear] = useState(false);
  const leave = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(leave.current), []);
  const seen = useWindowDimensions().height;
  const typing = web && near && !wide && seen < 600;
  const [boxH, setBoxH] = useState(112);
  const card = useRef<View | null>(null);
  useEffect(() => {
    if (!typing || typeof window === 'undefined') return;
    // If the page was part-way down when the keyboard came up, bring the foot of the box into what's left of the screen.
    const t = setTimeout(() => {
      const el = card.current as unknown as HTMLElement | null;
      const v = window.visualViewport;
      if (!el || !v) return;
      const under = el.getBoundingClientRect().bottom + 10 - (v.offsetTop + v.height);
      let n = el.parentElement;
      while (n && !(/(auto|scroll)/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight)) n = n.parentElement;
      if (n && under > 0) n.scrollTop += under;
    }, 120);
    return () => clearTimeout(t);
  }, [typing, seen, boxH]);

  useGrow(inputRef, text, 140);
  // What they're typing, read a moment after they pause.
  const typed = useLater(text, 380);
  const read = useMemo(() => {
    const t = typed.trim();
    if (!t) return null;
    const m = sceneFor(t);
    const w = m.word ? whereIs(m.word, null) : null;
    return { place: w ? { ...w, name: cap(m.word!) } : null, people: peopleIn(t), mode: modeIn(t) };
  }, [typed]);
  const world = read?.place ?? page;

  const [minute, setMinute] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setMinute(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const [lat, lon] = world.at;
  const air = useAir(world.at);
  const grey = air?.grey ?? 0;
  const sky = useMemo(() => skyAt([lat, lon], minute, grey), [lat, lon, minute, grey]);
  // The weather for every page, in one small request once the first view is up.
  const everywhere = pages.map((p) => p.at.join()).join(';');
  useEffect(() => {
    const t = setTimeout(() => wantWeather(everywhere.split(';').map((s) => s.split(',').map(Number) as [number, number])), 480);
    return () => clearTimeout(t);
  }, [everywhere]);
  useChrome(sky.top);

  // Left alone, it turns a few pages to show there is more, then comes back and waits.
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!web || typeof window === 'undefined') return;
    const stop = () => setTouched(true);
    const on = ['pointerdown', 'touchstart', 'wheel', 'keydown'] as const;
    on.forEach((e) => window.addEventListener(e, stop, { passive: true, once: true }));
    return () => on.forEach((e) => window.removeEventListener(e, stop));
  }, []);
  const auto = !touched && !quiet && !calm && !text && web && ['high', 'low'].includes(gpuTier());
  const turned = useRef(0);
  const go = useRef(onIndex);
  const ids = useRef<string[]>([]);
  useEffect(() => {
    go.current = onIndex;
    ids.current = pages.map((p) => p.id);
  });
  useEffect(() => {
    if (!auto || pages.length < 3 || turned.current > 3) return;
    const on = turned.current >= 3 ? 0 : (index + 1) % pages.length;
    const turnIt = () => {
      if (document.visibilityState !== 'visible') return;
      // Not to a photo that isn't here yet: on a slow connection the first one simply stays.
      if (!havePic(ids.current[on])) {
        t = setTimeout(turnIt, 1500);
        return;
      }
      turned.current += 1;
      go.current(on, 'auto');
    };
    let t = setTimeout(turnIt, turned.current ? 5200 : 6500);
    return () => clearTimeout(t);
  }, [auto, index, pages.length]);

  const turn = (step: number, by: 'swipe' | 'arrow') => {
    if (text.trim()) return;
    onIndex((index + step + pages.length) % pages.length, by);
  };

  const picture = typing ? Math.round(Math.min(330, Math.max(160, seen - WORDS - boxH - 12))) : Math.round(Math.min(wide ? 700 : 600, Math.max(wide ? 380 : 330, height - NAV - insets.bottom - PANEL)));
  const got = read ? [read.place?.name, read.people ? (read.people === 1 ? 'just you' : `${read.people} people`) : null, read.mode ? (read.mode === 'flight' ? 'by air' : `by ${read.mode}`) : null].filter(Boolean) : [];
  const line = text.trim() ? (got.length ? `Got it: ${got.join(', ')}. Add dates, budget or food if you like.` : 'Say where, when and how many of you. Rough is fine.') : page.line;
  // Pale words need an edge where a cloud drifts behind them.
  const lift = web && sky.dark ? ({ textShadow: '0 1px 3px rgba(10, 16, 44, 0.65)' } as object) : null;
  // The pages on either side, and the one after next: it turns by itself at first.
  const beside = [1, -1, 2].map((d) => pages[(index + d + pages.length) % pages.length].id);
  const time = clockAt(world.id, minute);
  const away = !/^(any:|wild)/.test(world.id) && time !== clockAt('bengaluru', minute);

  return (
    <View style={{ backgroundColor: sky.ground, ...(web ? ({ transitionProperty: 'background-color', transitionDuration: '900ms' } as object) : null) }}>
      <World
        id={world.id}
        place={world.name}
        name={world.name}
        local={world.local}
        at={world.at}
        height={picture}
        lit={page.lit ?? 1}
        roof={1 - (Math.max(insets.top, 0) + 52) / picture}
        onTurn={(s) => turn(s, 'swipe')}
        note={!world.own}
        next={beside}>
        <View style={{ position: 'absolute', top: Math.max(insets.top, 0) + 14, left: 20, right: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Starting from ${city}. Change city`} onPress={onCity} hitSlop={10} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingVertical: 6 }, pointer, pressed && { opacity: 0.6 }]}>
            <T v="bodyStrong" c={sky.ink} style={[{ fontSize: 15, lineHeight: 20 }, lift]}>{`From ${city}`}</T>
            <Icon name="chevron-down" size={15} color={sky.ink} strokeWidth={2.2} />
          </Pressable>
          <T v="bodyStrong" c={sky.ink} style={[{ fontSize: 15, lineHeight: 20, fontVariant: ['tabular-nums'] }, lift]}>
            {[air ? `${air.word ? `${air.word}, ` : ''}${String(air.temp).replace('-', '−')}°` : null, away ? `${time} there` : time].filter(Boolean).join(', ')}
          </T>
        </View>
        {wide && !text.trim() ? (
          <>
            <Turn side="left" onPress={() => turn(-1, 'arrow')} />
            <Turn side="right" onPress={() => turn(1, 'arrow')} />
          </>
        ) : null}
      </World>

      <Seam colour={sky.ground} />
      <View style={{ width: '100%', maxWidth: wide ? 720 : undefined, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 3, paddingBottom: 34, gap: 12 }}>
        <View style={{ minHeight: 60, justifyContent: 'center' }}>
          {near && !text.trim() ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ marginHorizontal: -20, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20, alignItems: 'center' }}>
              {examples(dates).map((e) => (
                <Slip
                  key={e.label}
                  label={e.label}
                  onPress={() => {
                    onText(e.text);
                    onExample(e.label);
                  }}
                />
              ))}
              <Slip label="Step by step" onPress={onSteps} />
            </ScrollView>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <T c="#E6ECF7" lines={3} style={{ flex: 1, fontSize: 15, lineHeight: 20 }}>
                {line}
              </T>
              {page.action && !text.trim() ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={page.action.long}
                  onPress={page.action.go}
                  style={({ pressed }) => [
                    { backgroundColor: '#F0A63C', borderRadius: radius.button, paddingVertical: 12, paddingHorizontal: 15, transform: [{ translateY: pressed ? 1 : 0 }], ...({ boxShadow: pressed ? 'none' : '0 2px 0 rgba(3, 8, 22, 0.6)' } as ViewStyle) },
                    pointer,
                  ]}>
                  <T v="bodyStrong" c="#0F1B2E" style={{ lineHeight: 20 }}>
                    {page.action.label}
                  </T>
                </Pressable>
              ) : null}
            </View>
          )}
        </View>

        <View ref={card as never} onLayout={(e) => setBoxH(Math.round(e.nativeEvent.layout.height))} style={{ backgroundColor: c.card, borderRadius: radius.card, paddingTop: 12, paddingBottom: 6, paddingHorizontal: 14, ...({ boxShadow: focus ? '0 0 0 2px #F0A63C, 0 2px 0 2px rgba(3, 8, 22, 0.6)' : '0 2px 0 rgba(3, 8, 22, 0.6), 0 12px 24px -10px rgba(3, 8, 22, 0.7)' } as ViewStyle) }}>
          <TextInput
            ref={inputRef as never}
            value={text}
            onChangeText={onText}
            onFocus={() => {
              clearTimeout(leave.current);
              setFocus(true);
              setNear(true);
              setTouched(true);
            }}
            onBlur={() => {
              setFocus(false);
              leave.current = setTimeout(() => setNear(false), 400);
            }}
            multiline
            enterKeyHint="go"
            accessibilityLabel="Describe your trip"
            placeholder={`4 of us, hills, ${dates.next} weekend, veg food, bus is fine`}
            placeholderTextColor={c.mute}
            onKeyPress={(e) => {
              const ev = e.nativeEvent as { key: string; shiftKey?: boolean; isComposing?: boolean };
              if (web && ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
                (e as unknown as { preventDefault?: () => void }).preventDefault?.();
                onSubmit();
              }
            }}
            style={[{ fontFamily: 'Anek_400', fontSize: 18, lineHeight: 24, color: c.text, minHeight: 50, maxHeight: 140, padding: 0, textAlignVertical: 'top' }, web ? ({ outlineStyle: 'none' } as object) : null]}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginLeft: -6 }}>
            <View style={{ flexDirection: 'row' }}>
              <Tool icon="link" label="Link" onPress={onLink} />
              <Tool icon="photo" label="Photo" onPress={onPhoto} />
              {voice.available ? <Tool icon="microphone" label={voice.listening ? 'Stop' : 'Voice'} on={voice.listening} onPress={() => (voice.listening ? voice.stop() : voice.start())} /> : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Plan it"
              disabled={!text.trim()}
              onPress={onSubmit}
              style={({ pressed }) => [{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginRight: -4, backgroundColor: text.trim() ? c.action : c.sunken, transform: [{ translateY: pressed ? 1 : 0 }] }, text.trim() ? pointer : null]}>
              <Icon name="arrow-up" size={21} color={text.trim() ? '#FFFFFF' : c.mute} strokeWidth={2.4} />
            </Pressable>
          </View>
        </View>

        <Strip pages={pages} index={index} label={label} dim={!!text.trim()} onPick={(i) => {
          if (text.trim()) onText('');
          onIndex(i, 'tag');
        }} />
      </View>
    </View>
  );
}

/** The row of place names: tap one and the page turns to it. */
function Strip({ pages, index, label, dim, onPick }: { pages: Page[]; index: number; label: string; dim: boolean; onPick: (i: number) => void }) {
  const at = useRef<Record<string, { x: number; w: number }>>({});
  const list = useRef<ScrollViewInstance | null>(null);
  const [wide, setWide] = useState(0);
  const key = pages[index]?.key;
  useEffect(() => {
    const p = at.current[key];
    if (p && wide) list.current?.scrollTo({ x: Math.max(0, p.x - wide / 2 + p.w / 2), animated: true });
  }, [key, wide]);
  const first = pages.findIndex((p) => p.key !== 'trip' && p.key !== 'home');
  return (
    <ScrollView
      ref={list}
      horizontal
      showsHorizontalScrollIndicator={false}
      role="tablist"
      aria-label="Places"
      onLayout={(e) => setWide(e.nativeEvent.layout.width)}
      style={{ marginHorizontal: -20, flexGrow: 0, opacity: dim ? 0.55 : 1 }}
      contentContainerStyle={{ paddingHorizontal: 20, alignItems: 'center' }}>
      {pages.map((p, i) => {
        const on = i === index && !dim;
        return (
          <View key={p.key} style={{ flexDirection: 'row', alignItems: 'center' }} onLayout={(e) => (at.current[p.key] = { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width })}>
            {i === first ? (
              <T v="label" c="#F0B95C" style={{ marginLeft: i ? 12 : 0, marginRight: 4, paddingLeft: i ? 12 : 0, borderLeftWidth: i ? 1 : 0, borderColor: 'rgba(255,255,255,0.2)' }}>
                {label}
              </T>
            ) : null}
            <Pressable
              accessibilityRole="tab"
              aria-selected={on}
              accessibilityLabel={p.tag}
              onPress={() => onPick(i)}
              style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 9, paddingHorizontal: 9, marginLeft: i === 0 ? -9 : 0 }, pointer, pressed && { opacity: 0.6 }]}>
              {p.icon ? <Icon name={p.icon} size={15} color={on ? '#FFFFFF' : '#B6C3DC'} /> : null}
              <View>
                <T c={on ? '#FFFFFF' : '#B6C3DC'} style={{ fontFamily: on ? 'Anek_700' : 'Anek_500', fontSize: 15, lineHeight: 20 }}>
                  {p.tag}
                </T>
                {on ? <View style={{ position: 'absolute', left: 0, right: 0, bottom: -4, height: 2, backgroundColor: '#F0A63C' }} /> : null}
              </View>
            </Pressable>
          </View>
        );
      })}
    </ScrollView>
  );
}

/** A small paper slip with a ready-made sentence. */
function Slip({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      // Keep the keyboard up: the box shouldn't lose focus before the tap lands.
      {...(web ? ({ onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() } as object) : {})}
      style={({ pressed }) => [{ backgroundColor: '#FDF6E7', borderRadius: 6, paddingVertical: 9, paddingHorizontal: 12, transform: [{ translateY: pressed ? 1 : 0 }], ...({ boxShadow: pressed ? 'none' : '0 2px 0 rgba(3, 8, 22, 0.6)' } as ViewStyle) }, pointer]}>
      <T v="label" c="#0F1B2E" style={{ fontSize: 14, lineHeight: 18 }}>
        {label}
      </T>
    </Pressable>
  );
}

function Tool({ icon, label, onPress, on }: { icon: IconName; label: string; onPress: () => void; on?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 44, paddingHorizontal: 8, opacity: pressed ? 0.6 : 1 }, pointer]}>
      <Icon name={icon} size={18} color={on ? c.alert : c.textSecondary} />
      <T v="label" c={on ? 'danger' : 'textSecondary'} style={{ fontSize: 14, lineHeight: 18 }}>
        {label}
      </T>
    </Pressable>
  );
}

/** Page-turn buttons for people with a mouse. */
function Turn({ side, onPress }: { side: 'left' | 'right'; onPress: () => void }) {
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: 'center', alignItems: side === 'left' ? 'flex-start' : 'flex-end', paddingHorizontal: 24 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={side === 'left' ? 'Previous place' : 'Next place'} onPress={onPress} style={({ pressed }) => [{ width: 46, height: 46, borderRadius: 23, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', transform: [{ translateY: pressed ? 1 : 0 }], ...({ boxShadow: '0 2px 0 rgba(6, 18, 48, 0.4), 0 8px 18px -6px rgba(6, 18, 48, 0.5)' } as ViewStyle) }, pointer]}>
        <Icon name={side === 'left' ? 'chevron-left' : 'chevron-right'} size={22} color="#0F1B2E" />
      </Pressable>
    </View>
  );
}
