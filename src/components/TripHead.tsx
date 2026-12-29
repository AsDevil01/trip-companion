// The top of every trip screen: a living picture of the place, the trip's name on the ground below, and the tabs as
// the tops of pages. It folds away to one line as you scroll down.
import { router } from 'expo-router';
import { type TabListProps, type TabTriggerSlotProps } from 'expo-router/ui';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Icon, type IconName } from '@/components/Icon';
import { T } from '@/components/ui';
import { World } from '@/components/World';
import { useChrome } from '@/lib/chrome';
import { compactRange } from '@/lib/format';
import type { Page } from '@/lib/head';
import { motionTag } from '@/lib/motion';
import { type Sky, skyAt } from '@/lib/world/sky';
import { useAir } from '@/lib/world/weather';
import { whereIs } from '@/lib/world/where';
import { shareTo, transitionPress } from '@/lib/transitions';
import type { Booking, Member, Trip } from '@/lib/types';
import { useTheme } from '@/theme';

const web = Platform.OS === 'web';
const pointer: ViewStyle = web ? ({ cursor: 'pointer' } as ViewStyle) : {};
const PICTURE = 172;
/** Where the buttons lie over the sky: back on the left, up to two on the right. */
const buttons = (inset: number): [number, number, number, number][] => [
  [14, inset + 9, 36, 36],
  [-202, inset + 9, 190, 36],
];
const TITLE = 64;
const TABS = 42;
const BAR = 54;
export const headHeights = (inset: number) => ({ room: PICTURE + TITLE + TABS + inset, tight: BAR + TABS + inset });

type Props = {
  trip: Trip;
  members: Member[];
  bookings: Booking[];
  here: string[];
  fresh: number;
  inChat: boolean;
  onBack: () => void;
};
type TabRow = { active: number; count: number; ground: string; page?: Page };

/** Only the plan opens on the picture. The other tabs are pages of their own, so there the header stays small. */
export function TripHead({ trip, members, bookings, here, fresh, inChat, slim, onBack, row, host, path, children, style: _style, ...rest }: Props & TabListProps & { slim: boolean; row: TabRow; host: React.RefObject<unknown>; path: string }) {
  const insets = useSafeAreaInsets();
  const { room, tight } = headHeights(insets.top);
  const place = trip.destination ?? (trip.plan ? trip.title : 'Somewhere good');
  const w = useMemo(() => whereIs(place, trip.theme, trip.destination ? trip.title : null), [place, trip.theme, trip.destination, trip.title]);
  const { ground, top } = useSky(w.at);
  const [folded, setFolded] = useState(false);
  useChrome(folded ? ground : top);
  const done = bookings.filter((b) => b.status !== 'to_book').length;
  const head = useRef<HTMLElement | null>(null);
  const picture = useRef<HTMLElement | null>(null);
  const name = useRef<HTMLElement | null>(null);
  const sub = useRef<HTMLElement | null>(null);
  const tools = useRef<HTMLElement | null>(null);
  const lid = useRef<HTMLElement | null>(null);
  const size = trip.title.length <= 21 ? 29 : trip.title.length <= 28 ? 24 : 20;

  // Folds with the scroll of whichever tab is showing, straight on the elements so it never waits for a render.
  useEffect(() => {
    if (!web) return;
    const el = host.current as HTMLElement | null;
    if (!el || typeof el.addEventListener !== 'function') return;
    const max = room - tight;
    let raf = 0;
    let y = 0;
    // Folded, the name sits between the back button and the ones on the right (their words are tucked away by then).
    const small = 19 / size;
    const right = 12 + 36 + (inChat ? 0 : 8 + (fresh ? 62 : 36)) + 12;
    const put = () => {
      raf = 0;
      const s = Math.min(max, Math.max(0, y));
      const p = s / max;
      const set = (n: HTMLElement | null, v: string) => n && (n.style.transform = v);
      set(head.current, `translateY(${-s}px)`);
      set(tools.current, `translateY(${s}px)`);
      set(picture.current, `translateY(${s * 0.45}px)`);
      set(name.current, `translate(${44 * p}px, ${16 * p}px) scale(${1 - (1 - small) * p})`);
      if (name.current && head.current) {
        const all = head.current.clientWidth - 40;
        name.current.style.width = p ? `${Math.round(all + (Math.min(all, (all + 40 - 64 - right) / small) - all) * p)}px` : '';
      }
      if (sub.current) sub.current.style.opacity = String(Math.max(0, 1 - p * 2.4));
      if (lid.current) lid.current.style.opacity = String(Math.max(0, p * 2 - 1));
      if (head.current) head.current.dataset.tight = p > 0.55 ? '1' : '';
      setFolded(p > 0.55);
    };
    const isPage = (n: EventTarget | null): n is HTMLElement => n instanceof HTMLElement && n.scrollHeight > n.clientHeight && n.clientHeight > 220 && /(auto|scroll)/.test(getComputedStyle(n).overflowY);
    const on = (e: Event) => {
      if (slim || !isPage(e.target)) return;
      y = e.target.scrollTop;
      if (!raf) raf = requestAnimationFrame(put);
    };
    el.addEventListener('scroll', on, { capture: true, passive: true });
    // A different tab: fold or unfold to where that one is.
    if (head.current) head.current.dataset.ease = '1';
    const settle = () => {
      const page = slim ? null : [...el.querySelectorAll('div')].find((n) => n.offsetParent && isPage(n));
      y = slim ? max : (page?.scrollTop ?? 0);
      put();
    };
    settle();
    const t = setTimeout(settle, 90);
    const u = setTimeout(() => head.current && (head.current.dataset.ease = ''), 420);
    return () => {
      el.removeEventListener('scroll', on, { capture: true } as EventListenerOptions);
      clearTimeout(t);
      clearTimeout(u);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [host, room, tight, inChat, slim, path, size, fresh]);

  return (
    <View
      ref={head as never}
      {...motionTag({ head: '' })}
      style={[{ zIndex: 4, height: web ? room : undefined }, web ? ({ position: 'absolute', top: 0, left: 0, right: 0, willChange: 'transform' } as unknown as ViewStyle) : null]}>
      <View ref={(el: unknown) => shareTo(el, place)} style={{ height: PICTURE + insets.top, overflow: 'hidden', backgroundColor: ground }}>
        <View ref={picture as never} {...motionTag({ move: '' })}>
          <World id={w.id} place={w.name} at={w.at} height={PICTURE + insets.top} over={buttons(insets.top)} lit={bookings.length ? 0.35 + (0.65 * done) / bookings.length : 1} note={!w.own} />
        </View>
        {/* Folded, what's left of the picture lies behind the phone's clock: the ground covers it. */}
        {web && insets.top ? <View ref={lid as never} pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: insets.top, backgroundColor: ground, opacity: 0 }} /> : null}
      </View>
      <View style={{ height: TITLE, marginTop: -1, backgroundColor: ground, paddingHorizontal: 20, paddingTop: 2 }}>
        <View ref={name as never} {...motionTag({ move: '' })} style={{ transformOrigin: 'left center' } as ViewStyle}>
          <T v="display" c="#FFFFFF" lines={1} style={{ fontSize: size, lineHeight: 34 }}>
            {trip.title}
          </T>
        </View>
        <View ref={sub as never} {...motionTag({ move: '' })}>
          <WhoWhen trip={trip} members={members} here={here} ring={ground} />
        </View>
      </View>
      <View style={{ backgroundColor: ground, marginTop: -1 }}>
        <PageTabs {...rest} {...row}>
          {children}
        </PageTabs>
      </View>
      <View ref={tools as never} {...motionTag({ move: '' })} style={{ position: 'absolute', top: insets.top + 9, left: 14, right: 12, flexDirection: 'row', justifyContent: 'space-between' }}>
        <Tools onBack={onBack} id={trip.id} fresh={fresh} inChat={inChat} />
      </View>
    </View>
  );
}

/**
 * The same picture and ground for screens that aren't a trip's tabs: planning, invites, stays. Scrolls with its page.
 * `bleed` is the page's side padding, which it runs across.
 */
export function PlaceHead({ place, theme, hint, lit = 1, title, line, onBack, backLabel = 'Back', right, picture = PICTURE, bleed = 20, children }: { place: string; theme?: string | null; hint?: string | null; lit?: number; title: string; line?: string; onBack?: () => void; backLabel?: string; right?: ReactNode; picture?: number; bleed?: number; children?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const w = useMemo(() => whereIs(place, theme, hint), [place, theme, hint]);
  const { ground, top } = useSky(w.at);
  useChrome(top);
  return (
    <View style={{ marginHorizontal: -bleed, marginTop: bleed ? -16 : 0, backgroundColor: ground }}>
      <World id={w.id} place={w.name} at={w.at} height={picture + insets.top} over={buttons(insets.top)} lit={lit} note={!w.own} />
      <View style={{ backgroundColor: ground, marginTop: -1, paddingHorizontal: 20, paddingTop: 2, paddingBottom: 16, gap: 2 }}>
        <T v="display" c="#FFFFFF" lines={2} style={{ fontSize: title.length <= 21 ? 30 : 25, lineHeight: title.length <= 21 ? 33 : 28 }}>
          {title}
        </T>
        {line ? (
          <T c="#D5DEEE" style={{ fontSize: 15, lineHeight: 20 }}>
            {line}
          </T>
        ) : null}
        {children}
      </View>
      <View style={{ position: 'absolute', top: insets.top + 9, left: 14, right: 12, flexDirection: 'row', justifyContent: 'space-between' }}>
        {onBack ? <SkyButton icon="arrow-left" label={backLabel} onPress={onBack} /> : <View />}
        {right}
      </View>
    </View>
  );
}

/** On a wide screen the picture stands beside the plan, full height, like the open page of a book. */
export function TripPoster({ trip, members, bookings, here, fresh, inChat, onBack, height, width }: Props & { height: number; width: number }) {
  const place = trip.destination ?? (trip.plan ? trip.title : 'Somewhere good');
  const w = useMemo(() => whereIs(place, trip.theme, trip.destination ? trip.title : null), [place, trip.theme, trip.destination, trip.title]);
  const ground = useGround(w.at);
  const done = bookings.filter((b) => b.status !== 'to_book').length;
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width, height, backgroundColor: ground }}>
      <World id={w.id} place={w.name} name={w.say} local={w.local} at={w.at} height={height - 124} lit={bookings.length ? 0.35 + (0.65 * done) / bookings.length : 1} roof={1 - 66 / (height - 124)} note={!w.own} />
      <View style={{ paddingHorizontal: 28, gap: 6, paddingTop: 6 }}>
        <T v="display" c="#FFFFFF" lines={2} style={{ fontSize: 32, lineHeight: 34 }}>
          {trip.title}
        </T>
        <WhoWhen trip={trip} members={members} here={here} ring={ground} />
      </View>
      <View style={{ position: 'absolute', top: 16, left: 20, right: 20, flexDirection: 'row', justifyContent: 'space-between' }}>
        <Tools onBack={onBack} id={trip.id} fresh={fresh} inChat={inChat} />
      </View>
    </View>
  );
}

/** Laid over the line where a picture meets the ground below it: screens with odd pixel ratios would show a hair of light there. */
export const Seam = ({ colour }: { colour: string }) => <View style={{ height: 3, marginTop: -2, marginBottom: -1, backgroundColor: colour }} />;

/** The colours around a place's living picture right now, kept in step with the clock and the clouds. */
export function useSky(at: [number, number], live = true): Sky {
  const [lat, lon] = at;
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((v) => v + 1), 60_000);
    return () => clearInterval(t);
  }, []);
  const air = useAir(live ? at : null);
  return skyAt([lat, lon], new Date(), air?.grey ?? 0);
}
/** The ground colour under a place's picture right now. `live` is false for the small still pictures, which have no weather. */
export const useGround = (at: [number, number], live = true): string => useSky(at, live).ground;

function Tools({ onBack, id, fresh, inChat }: { onBack: () => void; id: string; fresh: number; inChat: boolean }) {
  return (
    <>
      <SkyButton icon="arrow-left" label="Back to trips" onPress={onBack} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {inChat ? null : <SkyButton icon="message" label={fresh ? `Chat, ${fresh} new` : 'Chat'} word="Chat" count={fresh} onPress={() => router.push(`/trip/${id}/chat` as never)} />}
        <SkyButton icon="user-plus" label="Invite" word="Invite" onPress={() => router.push(`/trip/${id}/invite` as never)} />
      </View>
    </>
  );
}

/** A small white button for use over pictures. */
export function SkyButton({ icon, label, word, count, onPress }: { icon: IconName; label: string; word?: string; count?: number; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        { height: 36, minWidth: 36, borderRadius: word ? 8 : 18, paddingHorizontal: word ? 10 : 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', transform: [{ translateY: pressed ? 1 : 0 }], ...({ boxShadow: pressed ? 'none' : '0 1px 0 rgba(6, 18, 48, 0.5), 0 4px 10px -3px rgba(6, 18, 48, 0.45)' } as ViewStyle) },
        pointer,
      ]}>
      <Icon name={icon} size={18} color="#0F1B2E" />
      {word ? (
        <View {...motionTag({ word: '' })} style={{ marginLeft: 6 }}>
          <T v="label" c="#0F1B2E" lines={1} style={{ fontSize: 14, lineHeight: 18 }}>
            {word}
          </T>
        </View>
      ) : null}
      {count ? (
        <View style={{ minWidth: 18, height: 18, borderRadius: 9, backgroundColor: '#C9432E', marginLeft: 6, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' }}>
          <T v="label" c="#FFFFFF" style={{ fontSize: 12, lineHeight: 15 }}>
            {count > 9 ? '9+' : String(count)}
          </T>
        </View>
      ) : null}
    </Pressable>
  );
}

function WhoWhen({ trip, members, here, ring }: { trip: Trip; members: Member[]; here: string[]; ring: string }) {
  const when = compactRange(trip.start_date, trip.end_date);
  const first = here.length === 1 ? (members.find((m) => m.user_id === here[0])?.name?.split(' ')[0] ?? 'Someone') : null;
  const who = trip.travellers > members.length ? `for ${trip.travellers}, ${members.length} joined` : `${members.length} ${members.length === 1 ? 'person' : 'people'}`;
  const live = here.length ? `${first ?? `${here.length} people`} here now` : null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, height: 24 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Open the group chat" hitSlop={8} onPress={() => router.push(`/trip/${trip.id}/chat` as never)} style={pointer}>
        <Faces people={[...members].sort((a, b) => Number(here.includes(b.user_id)) - Number(here.includes(a.user_id)))} here={here} ring={ring} />
      </Pressable>
      <T v="caption" c="#D5DEEE" lines={1} style={{ flex: 1 }}>
        {[when, live ?? who].filter(Boolean).join(', ')}
      </T>
    </View>
  );
}

/** Up to four overlapping initials of the people in the trip; a green dot on anyone who has it open now. */
export function Faces({ people, here = [], ring = '#FFFFFF', size = 24 }: { people: { user_id: string; name: string }[]; here?: string[]; ring?: string; size?: number }) {
  if (!people.length) return null;
  const shown = people.slice(0, 4);
  const more = people.length - shown.length;
  const disc: ViewStyle = { width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderColor: ring, alignItems: 'center', justifyContent: 'center' };
  return (
    <View style={{ flexDirection: 'row' }}>
      {shown.map((p, i) => (
        <View key={p.user_id} style={[disc, { marginLeft: i ? -7 : 0, backgroundColor: SHIRTS[i % SHIRTS.length] }]}>
          <T v="label" c="#0F1B2E" style={{ fontSize: size * 0.46, lineHeight: size * 0.56 }}>
            {(p.name || '?').trim().charAt(0).toUpperCase() || '?'}
          </T>
          {here.includes(p.user_id) ? <View accessibilityLabel={`${p.name} is here now`} style={{ position: 'absolute', right: -2, bottom: -2, width: 9, height: 9, borderRadius: 5, backgroundColor: '#3CCB7F', borderWidth: 1.5, borderColor: ring }} /> : null}
        </View>
      ))}
      {more > 0 ? (
        <View style={[disc, { marginLeft: -7, backgroundColor: '#FFFFFF' }]}>
          <T v="label" c="#0F1B2E" style={{ fontSize: size * 0.42, lineHeight: size * 0.5 }}>{`+${more}`}</T>
        </View>
      ) : null}
    </View>
  );
}
const SHIRTS = ['#F4C56E', '#A9CDEE', '#F0A493', '#A6D5BD'];

// ---------- tabs ----------
/** The tabs as the tops of pages: the open one is the page below. */
export function PageTabs({ children, style: _style, active = 0, count = 5, ground, page, wide, ...rest }: TabListProps & { active?: number; count?: number; ground?: string; page?: Page; wide?: boolean }) {
  const { c } = useTheme();
  const paper = page?.bg ?? c.page;
  const [w, setW] = useState(0);
  const inset = 12;
  const seg = w ? (w - inset * 2) / count : 0;
  return (
    <View {...rest} role="tablist" onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: TABS, flexDirection: 'row', paddingHorizontal: inset, backgroundColor: ground, borderBottomWidth: 0, ...(wide ? { height: TABS + 12, paddingTop: 12 } : null) }}>
      {seg ? (
        <View pointerEvents="none" {...motionTag({ pill: '' })} style={{ position: 'absolute', left: inset, top: wide ? 16 : 4, bottom: 0, width: seg, transform: [{ translateX: active * seg }] }}>
          <View {...motionTag({ paper: '' })} style={{ flex: 1, backgroundColor: paper, borderTopLeftRadius: 9, borderTopRightRadius: 9 }} />
          {/* Where the tab spreads into its page. */}
          <Svg width={9} height={9} viewBox="0 0 9 9" style={{ position: 'absolute', left: -8.5, bottom: 0 }}>
            <Path d="M9 0v9H0A9 9 0 0 0 9 0z" fill={paper} />
          </Svg>
          <Svg width={9} height={9} viewBox="0 0 9 9" style={{ position: 'absolute', right: -8.5, bottom: 0 }}>
            <Path d="M0 0v9h9A9 9 0 0 1 0 0z" fill={paper} />
          </Svg>
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function PageTab({ label, hide, ink, isFocused, ref: _ref, ...props }: TabTriggerSlotProps & { label: string; hide?: boolean; /** Words on the page this tab opens. */ ink?: string }) {
  const { dark } = useTheme();
  return (
    <Pressable
      {...props}
      onPress={(e) => transitionPress(e, props.onPress as never, 'fade')}
      accessibilityRole="tab"
      aria-selected={!!isFocused}
      style={({ pressed }) => [{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 3 }, hide && { display: 'none' }, pointer, pressed && !isFocused && { opacity: 0.7 }]}>
      <View>
        <T v="label" c={isFocused ? (ink ?? 'text') : '#BCC8DE'} style={{ fontSize: 15, lineHeight: 19, fontFamily: isFocused ? 'Anek_700' : 'Anek_600' }}>
          {label}
        </T>
        {/* At night the open page is nearly as dark as the ground; the line says which one it is. */}
        {isFocused && dark ? <View style={{ position: 'absolute', left: 0, right: 0, bottom: -4, height: 2, backgroundColor: '#F0A63C' }} /> : null}
      </View>
    </Pressable>
  );
}
