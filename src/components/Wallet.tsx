// The Book tab's tickets. What's still to book is only the outline of a ticket, waiting to be filled in; once it's booked
// it turns into paper, with its colour and a stamp.
import { ReactNode, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Icon, type IconName } from '@/components/Icon';
import { Photo } from '@/components/photo';
import { T } from '@/components/ui';
import { kindIcon } from '@/lib/bookingMeta';
import { day as dayText, inr, placeName } from '@/lib/format';
import type { Ride } from '@/lib/journey';
import { motionTag } from '@/lib/motion';
import type { Booking, StayOption, Trip } from '@/lib/types';
import { useTheme } from '@/theme';

const web = Platform.OS === 'web';
const pointer: ViewStyle = web ? ({ cursor: 'pointer' } as ViewStyle) : {};
/** The counter the tickets lie on. */
export type Counter = { bg: string; ink: string };
/** Printed on paper, tickets read the same by day and by night. */
const INK = '#0F1B2E';
const FAINT = '#4A586F';
const GREEN = '#1B7550';
const paperOf = (dark: boolean) => (dark ? '#EFE2C6' : '#FFFFFF');

/** Each kind of ride prints its tickets in its own colour. */
const PRINT: Record<string, string> = { bus: '#12244A', train: '#A8391F', flight: '#1B52B0', cab: '#1B6A4A', drive: '#1B6A4A', activity: '#6A3F8E', other: '#44526A' };

/** A ticket's outline: a bite out of each side where it tears, `cut` from the top. */
export const ticketPath = (w: number, h: number, cut: number, r = 11, n = 9) =>
  `M${r} 0H${w - r}A${r} ${r} 0 0 1 ${w} ${r}V${cut - n}A${n} ${n} 0 0 0 ${w} ${cut + n}V${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}H${r}A${r} ${r} 0 0 1 0 ${h - r}V${cut + n}A${n} ${n} 0 0 0 0 ${cut - n}V${r}A${r} ${r} 0 0 1 ${r} 0Z`;
/** A luggage tag: the top corners cut off, a hole between them. */
const tagPath = (w: number, h: number, r = 11, k = 30) => `M${k + 4} 0H${w - k - 4}L${w} ${k}V${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}H${r}A${r} ${r} 0 0 1 0 ${h - r}V${k}Z`;

export function Shape({ path, fill, line, dashed, children, style }: { path: (w: number, h: number) => string; fill?: string; line?: string; dashed?: boolean; children: ReactNode; style?: ViewStyle }) {
  const [box, setBox] = useState<[number, number] | null>(null);
  const { dark } = useTheme();
  return (
    <View
      onLayout={(e) => setBox([e.nativeEvent.layout.width, e.nativeEvent.layout.height])}
      style={[style, fill && web ? ({ filter: dark ? 'drop-shadow(0 2px 0 rgba(0,0,0,.5)) drop-shadow(0 6px 8px rgba(0,0,0,.4))' : 'drop-shadow(0 1.5px 0 rgba(90,50,0,.45)) drop-shadow(0 6px 7px rgba(90,50,0,.22))' } as unknown as ViewStyle) : null]}>
      {box ? (
        <Svg pointerEvents="none" width={box[0]} height={box[1]} style={[StyleSheet.absoluteFill, { overflow: 'visible' } as ViewStyle]}>
          <Path d={path(box[0], box[1])} fill={fill ?? (dark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(255, 255, 255, 0.22)')} stroke={line} strokeOpacity={0.8} strokeWidth={line ? 1.5 : 0} strokeDasharray={dashed ? '6 5' : undefined} />
        </Svg>
      ) : null}
      {children}
    </View>
  );
}

/** Where a ticket tears. */
export const Tear = ({ colour }: { colour: string }) => <View pointerEvents="none" style={{ marginHorizontal: 17, height: 0, borderTopWidth: 1.6, borderStyle: 'dashed', borderColor: colour }} />;

/** What to press: the whole ticket opens, this only says what for. */
function Call({ label, icon, bg, ink }: { label: string; icon?: IconName; bg: string; ink: string }) {
  return (
    <View style={{ height: 42, borderRadius: 9, paddingHorizontal: 15, backgroundColor: bg, flexDirection: 'row', alignItems: 'center', gap: 7 }}>
      {icon ? <Icon name={icon} size={17} color={ink} /> : null}
      <T v="bodyStrong" c={ink}>
        {label}
      </T>
    </View>
  );
}

export function Stamp({ colour, word = 'BOOKED', big }: { colour: string; word?: string; big?: boolean }) {
  return (
    <View {...motionTag({ check: '' })} accessible={false} style={{ borderWidth: 2.5, borderColor: colour, borderRadius: 5, paddingHorizontal: 9, paddingTop: 3, paddingBottom: 1, transform: [{ rotate: '-7deg' }], opacity: 0.9 }}>
      <T v="display" c={colour} style={big ? { fontSize: 27, lineHeight: 31, letterSpacing: 0.8 } : { fontSize: 19, lineHeight: 22, letterSpacing: 0.8 }}>
        {word}
      </T>
    </View>
  );
}

const pressIn = (pressed: boolean): ViewStyle => ({ transform: [{ translateY: pressed ? 1.5 : 0 }] });

/** The ride there or the ride home. */
export function RideTicket({ trip, b, ride, back, price, who, on, call, onPress }: { trip: Trip; b: Booking; ride: Ride | null; back: boolean; /** "₹950–1,400", when nothing is booked. */ price: string; who: string; on: Counter; call: string; onPress: () => void }) {
  const booked = b.status === 'booked';
  const from = placeName(back ? trip.destination : trip.start_city) || 'Home';
  const to = placeName(back ? trip.start_city : trip.destination) || 'The trip';
  const kind = ride?.kind ?? b.kind;
  const print = PRINT[kind] ?? PRINT.other;
  const { dark } = useTheme();
  const ink = booked ? INK : on.ink;
  const sub = booked ? FAINT : on.ink;
  const size = Math.max(from.length, to.length) > 11 ? 23 : 31;
  const HEAD = booked ? 40 : 0;
  const cut = HEAD + 132;
  const seats = [b.details.ticket?.seats && `Seats ${b.details.ticket.seats}`, b.amount ? inr(b.amount) : null].filter(Boolean).join(', ');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${back ? 'Getting back' : 'Getting there'}: ${ride?.title ?? ''}. ${who}`} onPress={onPress} style={({ pressed }) => [pointer, pressIn(pressed)]}>
      <Shape path={(w, h) => ticketPath(w, h, cut)} fill={booked ? paperOf(dark) : undefined} line={booked ? undefined : on.ink} dashed>
        {booked ? (
          <View style={{ height: HEAD, backgroundColor: print, borderTopLeftRadius: 11, borderTopRightRadius: 11, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <T v="bodyStrong" c="#FFFFFF" lines={1} style={{ flex: 1 }}>
              {ride?.title ?? 'Your ride'}
            </T>
            <T v="bodyStrong" c="#FFFFFF">
              {ride ? dayText(ride.date) : ''}
            </T>
          </View>
        ) : null}
        <View style={{ height: 132, paddingHorizontal: 17, justifyContent: 'center', gap: 9 }}>
          {booked ? null : (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
              <T v="bodyStrong" c={ink}>
                {back ? 'Getting back' : 'Getting there'}
              </T>
              <T v="bodyStrong" c={ink}>
                {ride ? dayText(ride.date) : ''}
              </T>
            </View>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <T v="display" c={ink} lines={1} style={{ fontSize: size, lineHeight: 36, flexShrink: 1 }}>
              {from}
            </T>
            <View style={{ flex: 1, minWidth: 46, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ flex: 1, height: 1.6, backgroundColor: ink, opacity: 0.45 }} />
              <Icon name={kindIcon[kind as keyof typeof kindIcon] ?? 'route'} size={24} color={booked ? print : ink} strokeWidth={1.7} />
              <View style={{ flex: 1, height: 1.6, backgroundColor: ink, opacity: 0.45 }} />
            </View>
            <T v="display" c={ink} lines={1} style={{ fontSize: size, lineHeight: 36, flexShrink: 1, textAlign: 'right' }}>
              {to}
            </T>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
            <T c={sub} style={{ fontSize: 15, lineHeight: 20 }}>
              {ride?.time ? `${ride.sure ? '' : 'about '}${ride.time}` : ' '}
            </T>
            <T c={sub} style={{ fontSize: 15, lineHeight: 20 }}>
              {ride?.inTime ? `${ride.sure ? '' : 'about '}${ride.inTime}` : ' '}
            </T>
          </View>
        </View>
        <Tear colour={booked ? '#B9C2CB' : on.ink} />
        <View style={{ minHeight: 74, paddingHorizontal: 17, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 1 }}>
            <T v="bodyStrong" c={ink} lines={2} style={{ lineHeight: 21 }}>
              {booked ? seats || 'Ticket saved' : ride?.title}
            </T>
            {!booked && price ? (
              <T c={sub} style={{ fontSize: 15, lineHeight: 20 }}>
                {`${price} each`}
              </T>
            ) : null}
            <T v="caption" c={sub} lines={2}>
              {who}
            </T>
          </View>
          {booked ? <Stamp colour={GREEN} /> : <Call label={call} bg={on.ink} ink={on.bg} />}
        </View>
      </Shape>
    </Pressable>
  );
}

/** Where you sleep: a room's tag, blank until there is a hotel. */
export function StayTag({ trip, b, name, line, who, on, list, onPress }: { trip: Trip; b: Booking; name: string; line: string; who: string; on: Counter; list: StayOption[]; onPress: () => void }) {
  const { dark } = useTheme();
  const booked = b.status === 'booked';
  const photo = b.details.hotel?.photo ?? list.find((s) => s.id && b.details.option && 'id' in b.details.option && s.id === b.details.option.id)?.photo ?? null;
  const hole = (
    <View pointerEvents="none" style={{ position: 'absolute', top: 9, left: 0, right: 0, alignItems: 'center' }}>
      <View style={{ width: 17, height: 17, borderRadius: 9, backgroundColor: on.bg, borderWidth: 2, borderColor: booked ? 'rgba(255,255,255,0.75)' : on.ink }} />
    </View>
  );
  if (booked)
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`Stay: ${name}. ${who}`} onPress={onPress} style={({ pressed }) => [pointer, pressIn(pressed)]}>
        <Shape path={(w, h) => tagPath(w, h)} fill={paperOf(dark)}>
          <View style={[{ height: 158, overflow: 'hidden' }, web ? ({ clipPath: 'polygon(34px 0, calc(100% - 34px) 0, 100% 30px, 100% 100%, 0 100%, 0 30px)' } as unknown as ViewStyle) : null]}>
            <Photo uri={photo} place={photo ? null : trip.destination} theme={trip.theme} style={StyleSheet.absoluteFill} />
          </View>
          {hole}
          <View style={{ paddingHorizontal: 17, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <T v="display" c={INK} lines={2} style={{ fontSize: 23, lineHeight: 25 }}>
                {name}
              </T>
              <T v="caption" c={FAINT}>
                {[line, b.amount ? inr(b.amount) : null].filter(Boolean).join(', ')}
              </T>
              <T v="caption" c={FAINT}>
                {who}
              </T>
            </View>
            <Stamp colour={GREEN} />
          </View>
        </Shape>
      </Pressable>
    );
  const seen = list.filter((s) => s.photo).slice(0, 3);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Stay: ${name}. ${who}`} onPress={onPress} style={({ pressed }) => [pointer, pressIn(pressed)]}>
      <Shape path={(w, h) => tagPath(w, h)} line={on.ink} dashed>
        {hole}
        <View style={{ paddingHorizontal: 17, paddingTop: 38, paddingBottom: 14, gap: 12 }}>
          {seen.length ? (
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {seen.map((s) => (
                <Photo key={s.id} uri={s.photo} round={6} style={{ flex: 1, height: 84 }} />
              ))}
            </View>
          ) : null}
          <View style={{ gap: 1 }}>
            <T v="display" c={on.ink} lines={2} style={{ fontSize: 26, lineHeight: 28 }}>
              {name}
            </T>
            <T c={on.ink} style={{ fontSize: 15, lineHeight: 20 }}>
              {line}
            </T>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <T v="caption" c={on.ink} lines={2} style={{ flex: 1 }}>
              {who}
            </T>
            <Call label={list.length ? 'Choose one' : 'Find a stay'} bg={on.ink} ink={on.bg} />
          </View>
        </View>
      </Shape>
    </Pressable>
  );
}

/** Everything else: a jeep, a boat, an entry ticket, or something booked for a plan that has changed. */
export function Stub({ b, name, line, who, on, call, onPress }: { b: Booking; name: string; line?: string; who: string; on: Counter; call: string; onPress: () => void }) {
  const { dark } = useTheme();
  const booked = b.status === 'booked' || !!b.details.old;
  const ink = booked ? INK : on.ink;
  const print = PRINT[b.kind] ?? PRINT.other;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${name}. ${who}`} onPress={onPress} style={({ pressed }) => [pointer, pressIn(pressed)]}>
      <Shape path={(w, h) => ticketPath(w, h, h / 2, 9, 7)} fill={booked ? paperOf(dark) : undefined} line={booked ? undefined : on.ink} dashed>
        <View style={{ minHeight: 78, paddingHorizontal: 19, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 13 }}>
          {booked ? (
            <View style={{ width: 42, height: 42, borderRadius: 8, backgroundColor: b.details.old ? '#7A8798' : print, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={kindIcon[b.kind]} size={22} color="#FFFFFF" />
            </View>
          ) : (
            <Icon name={kindIcon[b.kind]} size={26} color={ink} strokeWidth={1.7} />
          )}
          <View style={{ flex: 1, gap: 1 }}>
            <T v="bodyStrong" c={ink} lines={2} style={{ fontSize: 17, lineHeight: 21 }}>
              {name}
            </T>
            <T v="caption" c={booked ? FAINT : on.ink} lines={2}>
              {[line, who].filter(Boolean).join('. ')}
            </T>
          </View>
          {booked ? b.details.old ? null : <Stamp colour={GREEN} /> : <Call label={call} bg={on.ink} ink={on.bg} />}
        </View>
      </Shape>
    </Pressable>
  );
}

/** How far the booking has come: one small ticket for each thing, filled in once it's booked. */
export function Punched({ done, all, on }: { done: number; all: number; on: Counter }) {
  if (!all) return null;
  return (
    <View accessible={false} style={{ flexDirection: 'row', gap: 6 }}>
      {Array.from({ length: all }, (_, i) => (
        <View key={i} style={{ flex: 1, height: 15, borderRadius: 3, borderWidth: 1.6, borderColor: on.ink, borderStyle: i < done ? 'solid' : 'dashed', backgroundColor: i < done ? on.ink : 'transparent' }} />
      ))}
    </View>
  );
}
